import { publicArtwork } from '$lib/server/media';
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { createServerClient } from '$lib/supabase/server';
import type { Artwork } from '$lib/types/artwork';

export const load: PageServerLoad = async ({ locals, cookies }) => {
  if (!locals.user) {
    throw redirect(302, '/');
  }

  // RLS limits the rows to the signed-in user's own favourites.
  const { data, error } = await createServerClient(cookies)
    .from('favorites')
    .select(
      'illustrations(id, title, image_url, thumbnail_url, preview_url, description, tags, created_at)'
    );

  if (error) console.error('Favorites load failed:', error);

  const images = (data ?? [])
    .flatMap((row) => (row.illustrations ?? []) as unknown as Artwork | Artwork[])
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return { images: images.map(publicArtwork) };
};
