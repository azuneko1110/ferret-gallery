import { expect, it, vi } from 'vitest';
import { createUpload } from '../../src/lib/upload';
import { POST } from '../../src/routes/api/upload-complete/+server';
import { fakeCookies, jsonResponse } from './fakes';

vi.mock('$lib/server/imageVariants', () => ({
  generateVariantsFor: async () => ({
    thumbnailUrl: 'http://supabase.test/storage/v1/object/public/illustrations/thumb.webp',
    previewUrl: 'http://supabase.test/storage/v1/object/public/illustrations/preview.webp',
  }),
}));
const id = '12345678-1234-4123-8123-123456789abc';
const path = 'uploads/123-' + id + '.jpg';
const metadata = { title: 'One', tags: ['test'], description: null };
function complete(storagePath = path) {
  return POST({
    request: new Request('http://localhost/', {
      method: 'POST',
      body: JSON.stringify({ ...metadata, storagePath }),
    }),
    locals: { role: 'admin', user: {} },
    cookies: fakeCookies().cookies,
  } as unknown as Parameters<typeof POST>[0]);
}
it.each([true, false])(
  'keeps files when insert response is lost (committed=%s)',
  async (committed) => {
    let stored = false;
    const methods: string[] = [];
    let inserted;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
      if (input.includes('/list/')) return jsonResponse([{ name: path.slice(8) }]);
      methods.push(init.method!);
      if (init.method === 'POST') {
        inserted = JSON.parse(String(init.body));
        stored = committed;
        throw new TypeError('response lost');
      }
      return jsonResponse(stored ? [{ storage_path: path }] : []);
    });
    if (committed) {
      expect((await complete()).status).toBe(200);
      expect((await complete()).status).toBe(200);
    } else await expect(complete()).rejects.toMatchObject({ status: 503 });
    expect(inserted).toMatchObject({ id, storage_path: path });
    expect(methods.filter((m) => m === 'POST')).toHaveLength(1);
    expect(methods).not.toContain('DELETE');
  }
);
it('requires an exact storage object match', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([{ name: 'other.jpg' }]))
  );
  await expect(complete()).rejects.toMatchObject({ status: 400 });
});
it('retries metadata without reuploading and starts fresh for another file', async () => {
  const calls = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse({ signedUrl: 'put', path }))
    .mockResolvedValueOnce(jsonResponse({}))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(jsonResponse({}))
    .mockResolvedValueOnce(jsonResponse({ signedUrl: 'put2', path: 'second' }))
    .mockResolvedValueOnce(jsonResponse({}))
    .mockResolvedValueOnce(jsonResponse({}));
  vi.stubGlobal('fetch', calls);
  const upload = createUpload();
  const file = new File(['one'], 'one.jpg', { type: 'image/jpeg' });
  await expect(upload(file, metadata)).rejects.toThrow('offline');
  await upload(file, metadata);
  expect(calls.mock.calls[2][1].body).toBe(calls.mock.calls[3][1].body);
  await upload(new File(['two'], 'two.jpg'), metadata);
  expect(calls.mock.calls.map(([url]) => url)).toEqual([
    '/api/upload-url',
    'put',
    '/api/upload-complete',
    '/api/upload-complete',
    '/api/upload-url',
    'put2',
    '/api/upload-complete',
  ]);
});
