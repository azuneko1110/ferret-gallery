import type { SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { storeVariants, variantPath } from '$lib/server/imageVariants';

/** A storage bucket in memory; uploads whose path contains `failOn` are rejected. */
function fakeStorage(failOn?: string) {
  const files = new Map<string, Uint8Array>();
  const bucket = {
    upload: async (path: string, body: Uint8Array) => {
      if (failOn && path.includes(failOn)) return { error: new Error('upload rejected') };
      files.set(path, body);
      return { error: null };
    },
    remove: async (paths: string[]) => paths.forEach((path) => files.delete(path)),
    getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
  };
  return { files, client: { storage: { from: () => bucket } } as unknown as SupabaseClient };
}

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#c36' } });

const sizeOf = async (file?: Uint8Array) => {
  const { format, width, height } = await sharp(file).metadata();
  return { format, width, height };
};

it('names variants after the original', () => {
  expect(variantPath('uploads/a.b.png', 'thumbnail')).toBe('uploads/a.b.thumb.webp');
  expect(variantPath('uploads/a.png', 'preview')).toBe('uploads/a.preview.webp');
});

it.each(['jpeg', 'png', 'gif', 'webp', 'avif'] as const)('resizes %s to WebP', async (format) => {
  const { client, files } = fakeStorage();
  const result = await storeVariants(
    client,
    'uploads/a.img',
    await picture(1600, 800).toFormat(format).toBuffer()
  );

  expect(result.thumbnailUrl).toBe('https://cdn.test/uploads/a.thumb.webp');
  expect(await sizeOf(files.get('uploads/a.thumb.webp'))).toEqual({
    format: 'webp',
    width: 480,
    height: 240,
  });
  expect(await sizeOf(files.get('uploads/a.preview.webp'))).toEqual({
    format: 'webp',
    width: 1200,
    height: 600,
  });
});

it('turns sideways phone photos upright', async () => {
  const { client, files } = fakeStorage();
  const photo = await picture(1600, 800).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  await storeVariants(client, 'uploads/a.jpg', photo);
  expect(await sizeOf(files.get('uploads/a.thumb.webp'))).toMatchObject({
    width: 480,
    height: 960,
  });
});

it('does not enlarge small images', async () => {
  const { client, files } = fakeStorage();
  await storeVariants(client, 'uploads/a.png', await picture(200, 100).png().toBuffer());
  expect(await sizeOf(files.get('uploads/a.preview.webp'))).toMatchObject({
    width: 200,
    height: 100,
  });
});

it('rejects files that are not images', async () => {
  const { client, files } = fakeStorage();
  await expect(storeVariants(client, 'uploads/a.png', new Uint8Array([1, 2, 3]))).rejects.toThrow();
  expect(files.size).toBe(0);
});

it('removes the first variant when the second one fails', async () => {
  const { client, files } = fakeStorage('preview');
  await expect(
    storeVariants(client, 'uploads/a.png', await picture(800, 800).png().toBuffer())
  ).rejects.toThrow('upload rejected');
  expect(files.size).toBe(0);
});
