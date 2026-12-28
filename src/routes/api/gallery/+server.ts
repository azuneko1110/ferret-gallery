import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { galleryPage } from '$lib/server/gallery';
export const GET: RequestHandler = async ({ cookies, url }) => {
  const page = await galleryPage(cookies, url.searchParams);
  if (!page) throw error(503, 'Gallery unavailable.');
  return json(page);
};
