import { publicArtwork } from '$lib/server/media';
import type { PageServerLoad, Actions } from './$types';
import { createServerClient } from '$lib/supabase/server';
import { redirect, fail } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ locals, cookies, url }) => {
  if (!locals.user || locals.role !== 'admin') {
    throw redirect(302, '/');
  }

  const supabase = createServerClient(cookies);
  const filter = url.searchParams.get('filter') === 'unread' ? 'unread' : 'all';
  const page = Math.max(parseInt(url.searchParams.get('page') ?? '1', 10) || 1, 1);
  const pageSize = 20;
  const offset = (page - 1) * pageSize;

  let query = supabase
    .from('notifications')
    .select(
      'id, type, illustration_id, actor_name, comment_preview, rating_value, is_read, created_at, updated_at',
      { count: 'exact' }
    )
    .eq('recipient_id', locals.user.id)
    .order('created_at', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (filter === 'unread') {
    query = query.eq('is_read', false);
  }

  const { data: rows, count, error: fetchErr } = await query;

  if (fetchErr) {
    console.error('notifications page load failed:', fetchErr);
    return { notifications: [], total: 0, filter, page, pageSize, unreadCount: 0 };
  }

  // Fetch artwork details
  const illustrationIds = [...new Set((rows ?? []).map((r) => r.illustration_id))];
  const { data: artworks } = await supabase
    .from('illustrations')
    .select('id, title, image_url, thumbnail_url, preview_url')
    .in('id', illustrationIds);

  const artworkMap = new Map<string, { title: string; image_url: string }>();
  for (const a of artworks ?? []) {
    artworkMap.set(a.id, { title: a.title, image_url: publicArtwork(a).thumbnail_url });
  }

  const notifications = (rows ?? []).map((r) => {
    const artwork = artworkMap.get(r.illustration_id);
    return {
      id: r.id,
      type: r.type,
      illustration_id: r.illustration_id,
      actor_name: r.actor_name ?? 'Guest',
      comment_preview: r.comment_preview,
      rating_value: r.rating_value,
      is_read: r.is_read,
      created_at: r.created_at,
      updated_at: r.updated_at,
      artwork_title: artwork?.title ?? '',
      artwork_image_url: artwork?.image_url ?? '',
    };
  });

  const { count: unreadCount } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('recipient_id', locals.user.id)
    .eq('is_read', false);

  return {
    notifications,
    total: count ?? 0,
    filter,
    page,
    pageSize,
    unreadCount: unreadCount ?? 0,
  };
};

export const actions: Actions = {
  clearRead: async ({ locals, cookies }) => {
    if (!locals.user || locals.role !== 'admin') {
      return fail(403, { error: 'Admin access required.' });
    }

    const supabase = createServerClient(cookies);
    const { error: delErr } = await supabase
      .from('notifications')
      .delete()
      .eq('recipient_id', locals.user.id)
      .eq('is_read', true);

    if (delErr) {
      console.error('clear read notifications failed:', delErr);
      return fail(400, { error: 'Could not clear read notifications.' });
    }

    return { success: true };
  },
};
