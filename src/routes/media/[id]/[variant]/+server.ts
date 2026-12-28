import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { mediaCache } from '$lib/server/media';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const GET: RequestHandler = async ({ params: { id, variant } }) => {
  if (!UUID.test(id) || (variant !== 'thumb.webp' && variant !== 'preview.webp'))
    throw error(404, 'Image not found');
  const key = id + '/' + variant;
  const cached = mediaCache.has(key);
  const bytes = await mediaCache.fetch(key).catch(() => {
    throw error(502, 'Image unavailable');
  });
  if (!bytes) throw error(404, 'Image not found');
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': String(bytes.byteLength),
      'Cache-Control': 'public, max-age=604800',
      'X-Image-Cache': cached ? 'HIT' : 'MISS',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};
