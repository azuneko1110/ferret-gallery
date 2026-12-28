import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { load } from '../../src/routes/gallery/+page.server';
import { fakeCookies, jsonResponse } from './fakes';

type State = 'up' | 'refused' | 'hanging';

const ARTWORK = { id: 'art-1', title: 'First' };
const CARD = {
  ...ARTWORK,
  thumbnail_url: '/media/art-1/thumb.webp',
  preview_url: '/media/art-1/preview.webp',
  image_url: '/media/art-1/preview.webp',
};
const RATINGS = [{ illustration_id: ARTWORK.id, average: 4.5, count: 2 }];

let state: { illustrations: State; ratings: State };
let hanging: Set<string>;

beforeEach(() => {
  state = { illustrations: 'up', ratings: 'up' };
  hanging = new Set();
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const table = url.pathname.endsWith('/rpc/rating_summary') ? 'ratings' : 'illustrations';
    if (state[table] === 'refused') throw new TypeError('fetch failed');
    if (state[table] === 'hanging') {
      hanging.add(table);
      await new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          hanging.delete(table);
          reject(init.signal?.reason);
        });
      });
    }
    return jsonResponse(
      table === 'ratings' ? RATINGS : { images: [ARTWORK], total: 1, tagCounts: {} }
    );
  });
});
afterEach(() => {
  vi.useRealTimers();
});

/** Fails unless the page data is ready within 5 seconds. */
async function loadGallery() {
  const settled = vi.fn();
  const event = { cookies: fakeCookies().cookies } as unknown as Parameters<typeof load>[0];
  void Promise.resolve(load(event)).then(settled);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(settled).toHaveBeenCalledOnce();
  return settled.mock.calls[0][0];
}

it('returns artworks with their ratings', async () => {
  expect(await loadGallery()).toEqual({
    images: [CARD],
    total: 1,
    tagCounts: {},
    loadError: false,
    ratingAggregates: { [ARTWORK.id]: { average: 4.5, count: 2 } },
  });
});

it.each(['refused', 'hanging'] as const)(
  'shows the load error within 5 seconds when Supabase is unreachable (%s)',
  async (outage) => {
    state = { illustrations: outage, ratings: outage };
    expect(await loadGallery()).toEqual({
      images: [],
      total: 0,
      tagCounts: {},
      loadError: true,
      ratingAggregates: {},
    });
    expect(hanging).toEqual(new Set());
  }
);

it.each(['refused', 'hanging'] as const)(
  'still shows the artworks when only ratings are unavailable (%s)',
  async (outage) => {
    state.ratings = outage;
    expect(await loadGallery()).toEqual({
      images: [CARD],
      total: 1,
      tagCounts: {},
      loadError: false,
      ratingAggregates: {},
    });
  }
);
