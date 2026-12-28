import { publicArtwork } from '$lib/server/media';
import { createServerClient } from '$lib/supabase/server';
import { loadRatingAggregates } from './artworks';
import { limitedRead } from './timeLimit';
import type { Artwork } from '$lib/types/artwork';
import { error, type Cookies } from '@sveltejs/kit';

interface Page {
  images: Artwork[];
  total: number;
  tagCounts: Record<string, number> | null;
}

export async function galleryPage(cookies: Cookies, params?: URLSearchParams) {
  const db = createServerClient(cookies);
  const offset = Number(params?.get('offset') ?? 0);
  const sort = params?.get('sort') ?? 'newest';
  const query = params?.get('q')?.trim() ?? '';
  const seed = params?.get('seed') ?? '';
  const tags = params?.getAll('tag') ?? [];
  if (
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 2147483647 ||
    !['newest', 'top', 'random'].includes(sort) ||
    query.length > 500 ||
    seed.length > 64 ||
    tags.length > 100 ||
    tags.some((t) => t.length > 50)
  )
    throw error(400, 'Invalid gallery filters.');
  // Keep the four-second page budget even though ratings depend on the page IDs.
  let partial: Page | undefined;
  const ratingAggregates = await limitedRead(async (signal) => {
    const result = await db
      .rpc('gallery_page', {
        p_query: query,
        p_tags: tags,
        p_sort: sort,
        p_seed: seed,
        p_offset: offset,
        p_facets: !params,
      })
      .abortSignal(signal);
    if (!result?.data || result.error) {
      console.error('Gallery load failed:', result?.error ?? 'timed out');
      return null;
    }
    partial = result.data as Page;
    const ids = partial.images.map((i) => i.id);
    return ids.length ? loadRatingAggregates(db, signal, ids) : null;
  });
  if (!partial) return null;
  const { images, total, tagCounts } = partial;
  return {
    images: images.map(publicArtwork),
    total,
    tagCounts: tagCounts ?? {},
    ratingAggregates: ratingAggregates ?? {},
  };
}
