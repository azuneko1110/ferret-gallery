import type { PageServerLoad } from './$types';
import { createServerClient } from '$lib/supabase/server';
import { loadRatingAggregates } from '$lib/server/artworks';
import { limitedRead } from '$lib/server/timeLimit';
import type { Artwork } from '$lib/types/artwork';

export const load: PageServerLoad = async ({ cookies }) => {
  const supabase = createServerClient(cookies);

  const [images, ratingAggregates] = await Promise.all([
    limitedRead((signal) =>
      supabase
        .from('illustrations')
        .select('id, title, image_url, thumbnail_url, preview_url, description, tags, created_at')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .abortSignal(signal)
    ),
    // Limited separately, so slow ratings do not hide the artworks.
    limitedRead((signal) => loadRatingAggregates(supabase, signal)),
  ]);

  const loadError = !images || !!images.error;
  if (loadError) console.error('Gallery load failed:', images?.error ?? 'timed out');

  return {
    images: (images?.data ?? []) as Artwork[],
    loadError,
    ratingAggregates: ratingAggregates ?? {},
  };
};
