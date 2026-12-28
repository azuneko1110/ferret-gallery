import { publicArtwork } from '$lib/server/media';
import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createServerClient } from '$lib/supabase/server';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface NotificationRow {
  id: string;
  type: string;
  illustration_id: string;
  actor_name: string;
  comment_preview: string | null;
  rating_value: number | null;
  is_read: boolean;
  created_at: string;
  updated_at: string;
  artwork_title: string;
  artwork_image_url: string;
}

/**
 * GET /api/notifications
 * Query params:
 *   - limit: number of items (default 8, max 50)
 *   - offset: pagination offset (default 0)
 *   - filter: 'all' | 'unread' (default 'all')
 *   - count: if 'true', only return the unread count
 *
 * Returns notifications for the authenticated admin only.
 */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
  if (!locals.user || locals.role !== 'admin') {
    return json({ notifications: [], unreadCount: 0, total: 0 });
  }

  const supabase = createServerClient(cookies);
  const countOnly = url.searchParams.get('count') === 'true';
  const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '8', 10) || 8, 50);
  const offset = parseInt(url.searchParams.get('offset') ?? '0', 10) || 0;
  const filter = url.searchParams.get('filter') === 'unread' ? 'unread' : 'all';

  if (countOnly) {
    const { count, error: countErr } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', locals.user.id)
      .eq('is_read', false);

    if (countErr) {
      console.error('notification count failed:', countErr);
      return json({ unreadCount: 0 });
    }

    return json({ unreadCount: count ?? 0 });
  }

  let query = supabase
    .from('notifications')
    .select(
      'id, type, illustration_id, actor_name, comment_preview, rating_value, is_read, created_at, updated_at',
      { count: 'exact' }
    )
    .eq('recipient_id', locals.user.id)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (filter === 'unread') {
    query = query.eq('is_read', false);
  }

  const { data: rows, error: fetchErr, count } = await query;

  if (fetchErr) {
    console.error('notifications fetch failed:', fetchErr);
    return json({ notifications: [], unreadCount: 0, total: 0 });
  }

  if (!rows || rows.length === 0) {
    return json({ notifications: [], unreadCount: 0, total: count ?? 0 });
  }

  // Fetch artwork details for the notifications
  const illustrationIds = [...new Set(rows.map((r) => r.illustration_id))];
  const { data: artworks } = await supabase
    .from('illustrations')
    .select('id, title, image_url, thumbnail_url, preview_url')
    .in('id', illustrationIds);

  const artworkMap = new Map<string, { title: string; image_url: string }>();
  for (const a of artworks ?? []) {
    artworkMap.set(a.id, { title: a.title, image_url: publicArtwork(a).thumbnail_url });
  }

  const notifications: NotificationRow[] = rows.map((r) => {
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

  // Get unread count
  const { count: unreadCount } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('recipient_id', locals.user.id)
    .eq('is_read', false);

  return json({
    notifications,
    unreadCount: unreadCount ?? 0,
    total: count ?? 0,
  });
};

/**
 * PATCH /api/notifications
 * Body: { notificationId?: string, markAll?: boolean }
 *
 * Marks a single notification or all notifications as read.
 * Does NOT mark anything read just by opening the dropdown.
 */
export const PATCH: RequestHandler = async ({ request, locals, cookies }) => {
  if (!locals.user || locals.role !== 'admin') {
    throw error(403, 'Admin access required.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw error(400, 'Invalid request.');
  }

  const supabase = createServerClient(cookies);

  if ((body as { markAll?: unknown })?.markAll === true) {
    const { error: updateErr } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_id', locals.user.id)
      .eq('is_read', false);

    if (updateErr) {
      console.error('mark all read failed:', updateErr);
      throw error(400, 'Could not mark notifications as read.');
    }

    return json({ success: true });
  }

  const notificationId = (body as { notificationId?: unknown })?.notificationId;

  if (typeof notificationId !== 'string' || !UUID_RE.test(notificationId)) {
    throw error(400, 'Invalid notification id.');
  }

  const { error: updateErr } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('recipient_id', locals.user.id);

  if (updateErr) {
    console.error('mark read failed:', updateErr);
    throw error(400, 'Could not mark notification as read.');
  }

  return json({ success: true });
};

/**
 * DELETE /api/notifications
 * Body: { notificationId?: string, clearRead?: boolean }
 *
 * Deletes a single notification, or all read notifications.
 * Only the notification record is deleted — never the original content.
 */
export const DELETE: RequestHandler = async ({ request, locals, cookies }) => {
  if (!locals.user || locals.role !== 'admin') {
    throw error(403, 'Admin access required.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw error(400, 'Invalid request.');
  }

  const supabase = createServerClient(cookies);

  if ((body as { clearRead?: unknown })?.clearRead === true) {
    const { error: delErr } = await supabase
      .from('notifications')
      .delete()
      .eq('recipient_id', locals.user.id)
      .eq('is_read', true);

    if (delErr) {
      console.error('clear read failed:', delErr);
      throw error(400, 'Could not clear read notifications.');
    }

    return json({ success: true });
  }

  const notificationId = (body as { notificationId?: unknown })?.notificationId;

  if (typeof notificationId !== 'string' || !UUID_RE.test(notificationId)) {
    throw error(400, 'Invalid notification id.');
  }

  const { error: delErr } = await supabase
    .from('notifications')
    .delete()
    .eq('id', notificationId)
    .eq('recipient_id', locals.user.id);

  if (delErr) {
    console.error('notification delete failed:', delErr);
    throw error(400, 'Could not delete notification.');
  }

  return json({ success: true });
};
