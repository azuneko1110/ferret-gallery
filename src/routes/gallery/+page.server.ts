import type { PageServerLoad } from './$types';
import { createServerClient } from '$lib/supabase/server';
import { loadRatingAggregates } from '$lib/server/artworks';
import type { Artwork } from '$lib/types/artwork';

export const load: PageServerLoad = async ({ cookies }) => {
  const supabase = createServerClient(cookies);
  const [{ data, error }, ratingAggregates] = await Promise.all([
    supabase
      .from('illustrations')
      .select('id, title, image_url, thumbnail_url, preview_url, description, tags, created_at')
      .order('created_at', { ascending: false }),
    loadRatingAggregates(supabase),
  ]);

  if (error) console.error('Gallery load failed:', error);

  return {
    images: (data ?? []) as Artwork[],
    loadError: !!error,
    ratingAggregates,
  };
};
