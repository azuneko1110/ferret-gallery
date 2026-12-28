import { afterEach, expect, it, vi } from 'vitest';
import { favorites } from '$lib/stores/favorites';
import { readVisitorRating } from '$lib/stores/visitorId';
import { readDetails } from '$lib/details';
import { jsonResponse } from './fakes';

vi.mock('$app/environment', () => ({ browser: true }));
afterEach(() => {
  favorites.reset();
  vi.useRealTimers();
});

it('merges stale initial data with both adds and removals', async () => {
  favorites.seed(['old']);
  let finish!: (response: Response) => void;
  const slow = new Promise<Response>((resolve) => (finish = resolve));
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockReturnValueOnce(slow)
      .mockImplementation(() => jsonResponse({}))
  );
  const init = favorites.init();
  await favorites.toggle('new');
  await favorites.toggle('old');
  finish(jsonResponse({ favorites: ['old', 'other'] }));
  await init;
  expect(favorites.isFavorite('new')).toBe(true);
  expect(favorites.isFavorite('old')).toBe(false);
  expect(favorites.isFavorite('other')).toBe(true);
});

it('blocks duplicate toggles and unlocks after rollback', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const request = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse({}, 500))
    .mockResolvedValueOnce(jsonResponse({}));
  vi.stubGlobal('fetch', request);
  const first = favorites.toggle('one');
  expect(await favorites.toggle('one')).toBe(false);
  expect(await first).toBe(false);
  expect(favorites.isFavorite('one')).toBe(false);
  expect(await favorites.toggle('one')).toBe(true);
  expect(request).toHaveBeenCalledTimes(2);
});
it('restores a returning visitor rating without creating a new identifier', async () => {
  const getItem = vi.fn().mockReturnValueOnce(null).mockReturnValueOnce('saved');
  vi.stubGlobal('localStorage', { getItem });
  const fetch = vi.fn().mockResolvedValue(jsonResponse({ userRating: 4 }));
  vi.stubGlobal('fetch', fetch);
  const { signal } = new AbortController();
  expect(await readVisitorRating('art', signal)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(await readVisitorRating('art', signal)).toBe(4);
  expect(fetch).toHaveBeenCalledWith(
    '/api/ratings?ids=art&visitorId=saved',
    expect.objectContaining({ signal })
  );
});
it('allows retry after an unavailable or stalled preload', async () => {
  vi.useFakeTimers();
  const pending = readDetails(() => new Promise(() => {}));
  await vi.advanceTimersByTimeAsync(12000);
  expect(await pending).toBeNull();
  expect(await readDetails(async () => ({ type: 'loaded', status: 503 }))).toBeNull();
  expect(
    await readDetails(async () => {
      throw new Error('offline');
    })
  ).toBeNull();
  const data = {
    favoriteCount: 1,
    comments: [],
    ratingAverage: 4,
    ratingCount: 2,
    userRating: null,
  };
  expect(await readDetails(async () => ({ type: 'loaded', status: 200, data }))).toEqual(data);
  expect(vi.getTimerCount()).toBe(0);
});
