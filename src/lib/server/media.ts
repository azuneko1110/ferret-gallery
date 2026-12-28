import { LRUCache } from 'lru-cache';
import { createServerClient } from '$lib/supabase/server';
import type { Artwork } from '$lib/types/artwork';

type Sources = Pick<Artwork, 'id' | 'image_url' | 'thumbnail_url' | 'preview_url'>;
const base =
  import.meta.env.VITE_SUPABASE_URL.replace(/\/$/, '') +
  '/storage/v1/object/public/illustrations/uploads/';
const MB = 1024 * 1024;
// Avoid decoding many large originals at once in the 512 MiB container.
let activeResizes = 0;

// Page loads already have these paths. A shared link must also work after a restart.
const sources = new LRUCache<string, Sources>({
  max: 1024,
  ttl: 15 * 60 * 1000,
  fetchMethod: async (id) => {
    const { data, error } = await createServerClient()
      .from('illustrations')
      .select('id,image_url,thumbnail_url,preview_url')
      .eq('id', id)
      .abortSignal(AbortSignal.timeout(4000))
      .maybeSingle();
    if (error) throw new Error('Artwork lookup unavailable');
    return data ?? undefined;
  },
});

/** Keep the original Storage URL out of serialized page data as well as the DOM. */
export function publicArtwork<T extends Sources>(row: T) {
  const { id, image_url, thumbnail_url, preview_url } = row;
  sources.set(id, { id, image_url, thumbnail_url, preview_url });
  // image_url remains the card fallback, but can never point at an original.
  const thumb = '/media/' + id + '/thumb.webp';
  const preview = '/media/' + id + '/preview.webp';
  return { ...row, thumbnail_url: thumb, preview_url: preview, image_url: preview };
}

async function readImage(url: string, limit: number, signal: AbortSignal) {
  const res = await fetch(url, { signal, redirect: 'error' });
  if (!res.ok || !res.body || Number(res.headers.get('content-length')) > limit) {
    await res.body?.cancel();
    throw new Error('Storage image unavailable');
  }
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = res.body.getReader();
  while (true) {
    const { value: chunk, done } = await reader.read();
    if (done) break;
    length += chunk.byteLength;
    if (length > limit) {
      await reader.cancel();
      throw new Error('Image too large');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

function valid(url: string | null, pattern: RegExp): url is string {
  return !!url && url.startsWith(base) && pattern.test(url.slice(base.length));
}

// One container serves the gallery. Coalesce concurrent misses, and bound the
// cache by bytes (the whole collection currently needs about 16 MB).
export const mediaCache = new LRUCache<string, Buffer>({
  maxSize: 48 * MB,
  max: 2048,
  ttl: 7 * 24 * 60 * 60 * 1000,
  sizeCalculation: (bytes) => bytes.length,
  fetchMethod: async (key, _, { signal }) => {
    const [id, variant] = key.split('/');
    const row = await sources.fetch(id);
    if (!row) return;
    const thumb = variant === 'thumb.webp';
    const small = valid(row.thumbnail_url, /^[\w-]+\.thumb\.webp$/) ? row.thumbnail_url : null;
    const large = valid(row.preview_url, /^[\w-]+\.preview\.webp$/) ? row.preview_url : null;
    const url = thumb ? (small ?? large) : (large ?? small);
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(10000)]);
    if (url) {
      const bytes = await readImage(url, 2 * MB, deadline);
      if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP')
        throw new Error('Invalid WebP');
      return bytes;
    }
    // Only legacy rows without a stored variant can use this path. A failed
    // WebP request must never trigger a multi-megabyte original download.
    if (!valid(row.image_url, /^[\w-]+\.(png|jpe?g|webp|gif|avif)$/i)) return;
    if (activeResizes >= 2) throw new Error('Image resize capacity reached');
    activeResizes++;
    try {
      const { resizeToWebp, VARIANTS } = await import('./imageVariants');
      const { width, quality } = thumb ? VARIANTS.thumbnail : VARIANTS.preview;
      const original = await readImage(row.image_url, 10 * MB, deadline);
      return Buffer.from(await resizeToWebp(original, width, quality));
    } finally {
      activeResizes--;
    }
  },
});
