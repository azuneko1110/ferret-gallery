import type { PageServerLoad } from './$types';
import { createServerClient } from '$lib/supabase/server';
import { error } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params, locals, cookies }) => {
  const supabase = createServerClient(cookies);

  const { data: artwork, error: err } = await supabase
    .from('illustrations')
    .select('id, title, image_url, thumbnail_url, preview_url, description, tags, created_at')
    .eq('id', params.id)
    .maybeSingle();

  if (err || !artwork) {
    throw error(404, 'Artwork not found');
  }

  const loadComments = async () => {
    const { data: commentRows } = await supabase
      .from('comments')
      .select('id, illustration_id, user_id, content, created_at, updated_at')
      .eq('illustration_id', artwork.id)
      .order('created_at', { ascending: true });

    if (!commentRows || commentRows.length === 0) return [];

    const userIds = [...new Set(commentRows.map((c) => c.user_id).filter((id): id is string => id !== null))];
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, username')
      .in('id', userIds);

    const usernameMap = new Map<string, string>();
    for (const p of profiles ?? []) {
      usernameMap.set(p.id, p.username ?? '');
    }

    return commentRows.map((c) => ({
      id: c.id,
      user_id: c.user_id,
      content: c.content,
      created_at: c.created_at,
      updated_at: c.updated_at,
      author_username: c.user_id ? (usernameMap.get(c.user_id) ?? 'Anonymous') : 'Anonymous',
    }));
  };

  const [prevResult, nextResult, favResult, comments, ratingResult, ownRatingResult] = await Promise.all([
    supabase
      .from('illustrations')
      .select('id')
      .lt('created_at', artwork.created_at)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('illustrations')
      .select('id')
      .gt('created_at', artwork.created_at)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
    // RLS hides other users' favourites, so the total comes from a function.
    supabase.rpc('get_favorite_count', { p_illustration_id: artwork.id }),
    loadComments(),
    supabase.from('ratings').select('rating').eq('illustration_id', artwork.id),
    // Rating authorship is not readable through the data API; a server-side
    // function returns only the caller's own rating.
    locals.user
      ? supabase.rpc('get_user_rating', { p_illustration_id: artwork.id })
      : Promise.resolve({ data: null }),
  ]);

  if (favResult.error) console.error('favorite count failed:', favResult.error);

  let ratingAverage = 0;
  let ratingCount = 0;
  const ratingRows = ratingResult.data;
  if (ratingRows && ratingRows.length > 0) {
    const values = ratingRows.map((r: { rating: number }) => r.rating);
    ratingCount = values.length;
    ratingAverage = Math.round((values.reduce((a: number, b: number) => a + b, 0) / ratingCount) * 10) / 10;
  }

  const userRating = (ownRatingResult.data as number | null) ?? null;

  return {
    artwork,
    prevId: prevResult.data?.id ?? null,
    nextId: nextResult.data?.id ?? null,
    favoriteCount: (favResult.data as number | null) ?? 0,
    comments,
    user: locals.user,
    role: locals.role,
    ratingAverage,
    ratingCount,
    userRating,
  };
};
