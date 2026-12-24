/**
 * Generates resized WebP variants of an uploaded illustration and stores them
 * next to the original in the `illustrations` bucket.
 *
 * Supabase image transformations are not enabled for this project, so we do the
 * resizing ourselves with sharp. This module is shared by the upload flow
 * (src/routes/api/upload-complete) and the one-off backfill script
 * (scripts/backfill-thumbnails.ts), so it must not import any SvelteKit-only
 * modules ($lib, $env, ...).
 */
import sharp from 'sharp';
import type { SupabaseClient } from '@supabase/supabase-js';

export const BUCKET = 'illustrations';

export const VARIANTS = {
  // ~2x the widest grid column on a typical screen, so cards stay sharp on retina.
  thumbnail: { width: 480, quality: 75, suffix: 'thumb' },
  preview: { width: 1200, quality: 80, suffix: 'preview' },
} as const;

export type VariantName = keyof typeof VARIANTS;

/** `uploads/123-abc.png` -> `uploads/123-abc.thumb.webp` */
export function variantPath(storagePath: string, variant: VariantName): string {
  const base = storagePath.replace(/\.[^./]+$/, '');
  return `${base}.${VARIANTS[variant].suffix}.webp`;
}

/** Resizes an image to the given width (never upscaling) and encodes it as WebP. */
export async function resizeToWebp(
  input: Uint8Array,
  width: number,
  quality: number,
): Promise<Uint8Array> {
  return sharp(input, { failOn: 'error' })
    .rotate() // honour EXIF orientation before metadata is stripped
    .resize({ width, withoutEnlargement: true })
    .webp({ quality })
    .toBuffer();
}

export interface StoredVariants {
  thumbnailUrl: string;
  previewUrl: string;
  paths: string[];
}

/**
 * Builds both variants from the original bytes, uploads them, and returns their
 * public URLs. On failure, any variant that was already uploaded is removed.
 *
 * `upsert` must stay false for the request-scoped client: admins have INSERT but
 * not UPDATE on storage.objects. The service-role backfill passes true so it can
 * be re-run safely.
 */
export async function storeVariants(
  supabase: SupabaseClient,
  storagePath: string,
  original: Uint8Array,
  { upsert = false }: { upsert?: boolean } = {},
): Promise<StoredVariants> {
  const uploaded: string[] = [];
  const urls = {} as Record<VariantName, string>;

  try {
    for (const name of Object.keys(VARIANTS) as VariantName[]) {
      const { width, quality } = VARIANTS[name];
      const body = await resizeToWebp(original, width, quality);
      const path = variantPath(storagePath, name);

      const { error } = await supabase.storage.from(BUCKET).upload(path, body, {
        contentType: 'image/webp',
        cacheControl: '31536000',
        upsert,
      });
      if (error) throw error;

      uploaded.push(path);
      urls[name] = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    }
  } catch (err) {
    if (uploaded.length > 0 && !upsert) {
      await supabase.storage.from(BUCKET).remove(uploaded);
    }
    throw err;
  }

  return { thumbnailUrl: urls.thumbnail, previewUrl: urls.preview, paths: uploaded };
}

/** Downloads the original from storage and stores its variants. */
export async function generateVariantsFor(
  supabase: SupabaseClient,
  storagePath: string,
  options?: { upsert?: boolean },
): Promise<StoredVariants> {
  const { data, error } = await supabase.storage.from(BUCKET).download(storagePath);
  if (error || !data) throw error ?? new Error(`Could not download ${storagePath}`);
  const original = new Uint8Array(await data.arrayBuffer());
  return storeVariants(supabase, storagePath, original, options);
}
