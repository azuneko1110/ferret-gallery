import { afterEach, expect, it, vi } from 'vitest';
import { load } from '../../src/routes/artwork/[id]/+page.server';
import { load as layout } from '../../src/routes/+layout.server';
import { GET, POST } from '../../src/routes/api/ratings/+server';
import { fakeCookies, jsonResponse } from './fakes';

const id = '00000000-0000-4000-8000-000000000001';
const summary = { illustration_id: id, average: 1.4, count: 1100 };
const details = { artwork: { id }, comments: [], ratingAverage: 1.4, ratingCount: 1100 };
const event = { cookies: fakeCookies().cookies, locals: {}, params: { id } };
afterEach(() => vi.useRealTimers());

it.each([false, true])(
  'loads public details once and only requests a member rating when signed in (%s)',
  async (member) => {
    const calls = vi.fn(async (input: string) =>
      jsonResponse(input.endsWith('/artwork_details') ? details : 4)
    );
    vi.stubGlobal('fetch', calls);
    const locals = member ? { user: { id: 'member' }, role: 'user' } : {};
    const result = await load({ ...event, locals } as unknown as Parameters<typeof load>[0]);
    expect(result).toMatchObject({ ...details, userRating: member ? 4 : null });
    expect(calls).toHaveBeenCalledTimes(member ? 2 : 1);
  }
);
it('distinguishes a missing artwork from a stalled service and aborts unread counts', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(null)));
  await expect(load(event as unknown as Parameters<typeof load>[0])).rejects.toMatchObject({
    status: 404,
  });
  vi.useFakeTimers();
  const aborted = vi.fn();
  vi.stubGlobal(
    'fetch',
    (_input: string, init: RequestInit) =>
      new Promise((_, reject) => {
        init.signal?.addEventListener('abort', () => {
          aborted();
          reject(init.signal?.reason);
        });
      })
  );
  const stalled = expect(
    load(event as unknown as Parameters<typeof load>[0])
  ).rejects.toMatchObject({ status: 503 });
  const header = layout({
    ...event,
    locals: { user: { id }, role: 'admin' },
  } as unknown as Parameters<typeof layout>[0]);
  await vi.advanceTimersByTimeAsync(4001);
  await stalled;
  expect(await header).toMatchObject({ unreadNotifications: 0 });
  expect(aborted).toHaveBeenCalledTimes(2);
});
it('uses the same summary on GET and after saving a rating', async () => {
  const calls = vi.fn(async (input: string) =>
    jsonResponse(input.includes('/rating_summary') ? [summary] : 5)
  );
  vi.stubGlobal('fetch', calls);
  const url = new URL('http://localhost/api/ratings?ids=' + id + '&visitorId=' + id);
  const read = await GET({ ...event, url } as unknown as Parameters<typeof GET>[0]);
  expect(await read.json()).toEqual({ aggregates: { [id]: summary }, userRating: 5 });
  const request = new Request(url, {
    method: 'POST',
    body: JSON.stringify({ illustrationId: id, rating: 5, visitorId: id }),
  });
  const save = await POST({
    ...event,
    request,
    getClientAddress: () => '127.0.0.1',
  } as unknown as Parameters<typeof POST>[0]);
  expect(await save.json()).toEqual({ rating: 5, aggregate: summary });
});
