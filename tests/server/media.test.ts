import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { publicArtwork } from '$lib/server/media';
import { GET } from '../../src/routes/media/[id]/[variant]/+server';
import { jsonResponse } from './fakes';

const root = 'http://supabase.test/storage/v1/object/public/illustrations/uploads/';
const sample = () => ({
  id: randomUUID(),
  image_url: root + 'test.png',
  thumbnail_url: root + 'test.thumb.webp',
  preview_url: root + 'test.preview.webp',
});
const image = () => new Response('RIFF0000WEBPpayload');
function read(id: string, variant = 'thumb.webp') {
  return GET({ params: { id, variant } } as unknown as Parameters<typeof GET>[0]);
}

it('merges simultaneous requests and serves subsequent requests without another download', async () => {
  const row = sample();
  const fetch = vi.fn(image);
  vi.stubGlobal('fetch', fetch);
  expect(JSON.stringify(publicArtwork(row))).not.toContain('supabase.test');
  const results = await Promise.all(Array.from({ length: 20 }, () => read(row.id)));
  for (const response of results) expect(await response.text()).toBe('RIFF0000WEBPpayload');
  expect((await read(row.id)).headers.get('x-image-cache')).toBe('HIT');
  expect(fetch).toHaveBeenCalledTimes(1);
  await read(row.id, 'preview.webp');
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch).toHaveBeenCalledWith(
    row.preview_url,
    expect.objectContaining({ redirect: 'error' })
  );
});
it('resolves a cold share link through the public artwork record', async () => {
  const row = sample();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([row]))
    .mockImplementation(image);
  vi.stubGlobal('fetch', fetch);
  expect((await read(row.id)).status).toBe(200);
  expect(fetch.mock.calls[1][0]).toBe(row.thumbnail_url);
});
it('rejects unknown sizes, untrusted paths and non-artwork IDs before downloading', async () => {
  const row = sample();
  publicArtwork({
    ...row,
    image_url: 'https://other.test/test.png',
    thumbnail_url: root + '../test.thumb.webp',
    preview_url: null,
  });
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  for (const args of [
    [row.id, 'original.png'],
    ['invalid', 'thumb.webp'],
    [row.id, 'thumb.webp'],
  ]) {
    await expect(read(args[0], args[1])).rejects.toMatchObject({ status: 404 });
  }
  expect(fetch).not.toHaveBeenCalled();
});
it('does not cache failures or fetch the original when Storage fails', async () => {
  const row = sample();
  publicArtwork(row);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response('error', { status: 503 }))
    .mockResolvedValueOnce(new Response('not webp'))
    .mockResolvedValueOnce(new Response('large', { headers: { 'content-length': '3000000' } }))
    .mockImplementation(image);
  vi.stubGlobal('fetch', fetch);
  for (let i = 0; i < 3; i++) await expect(read(row.id)).rejects.toMatchObject({ status: 502 });
  expect((await read(row.id)).status).toBe(200);
  expect(fetch.mock.calls.every(([url]) => url === row.thumbnail_url)).toBe(true);
});
it('resizes a legacy original on the server only once', async () => {
  const row = sample();
  publicArtwork({ ...row, thumbnail_url: null, preview_url: null });
  const png = await sharp({ create: { width: 600, height: 300, channels: 3, background: 'white' } })
    .png()
    .toBuffer();
  const fetch = vi.fn().mockResolvedValue(new Response(new Uint8Array(png)));
  vi.stubGlobal('fetch', fetch);
  const result = await read(row.id);
  expect(await sharp(await result.arrayBuffer()).metadata()).toMatchObject({
    width: 480,
    format: 'webp',
  });
  await read(row.id);
  expect(fetch).toHaveBeenCalledTimes(1);
});
