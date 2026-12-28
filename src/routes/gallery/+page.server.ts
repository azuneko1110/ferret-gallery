import type { PageServerLoad } from './$types';
import { createServerClient } from '$lib/supabase/server';
import { loadRatingAggregates } from '$lib/server/artworks';
import { withinLimit } from '$lib/server/timeLimit';
import type { Artwork } from '$lib/types/artwork';

export const load: PageServerLoad = async ({ cookies }) => {
  const supabase = createServerClient(cookies);

  // Requests that take too long are aborted, so they do not pile up in an outage.
  const imagesAbort = new AbortController();
  const ratingsAbort = new AbortController();
  const [images, ratingAggregates] = await Promise.all([
    withinLimit(
      supabase
        .from('illustrations')
        .select('id, title, image_url, thumbnail_url, preview_url, description, tags, created_at')
        .order('created_at', { ascending: false })
        .abortSignal(imagesAbort.signal),
      () => imagesAbort.abort()
    ),
    // Limited separately, so slow ratings do not hide the artworks.
    withinLimit(loadRatingAggregates(supabase, ratingsAbort.signal), () => ratingsAbort.abort()),
  ]);

  const loadError = !images || !!images.error;
  if (loadError) console.error('Gallery load failed:', images?.error ?? 'timed out');

  return {
    images: (images?.data ?? []) as Artwork[],
    loadError,
    ratingAggregates: ratingAggregates ?? {},
  };
};
