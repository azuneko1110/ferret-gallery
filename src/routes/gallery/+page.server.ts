import type { PageServerLoad } from './$types';
import { galleryPage } from '$lib/server/gallery';

export const load: PageServerLoad = async ({ cookies }) => {
  const first = await galleryPage(cookies);
  return {
    images: first?.images ?? [],
    total: first?.total ?? 0,
    tagCounts: first?.tagCounts ?? {},
    ratingAggregates: first?.ratingAggregates ?? {},
    loadError: !first,
  };
};
