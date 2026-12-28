import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createServerClient } from '$lib/supabase/server';
import {
  addressKey,
  DB_RATE_LIMITED,
  enforceRateLimit,
  tooManyRequests,
} from '$lib/server/rateLimit';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_COMMENT_LENGTH = 2000;

interface CommentRow {
  id: string;
  illustration_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  author_username: string;
  author_role: string;
}

export const GET: RequestHandler = async ({ url, cookies }) => {
  const illustrationId = url.searchParams.get('illustrationId');
  if (!illustrationId || !UUID_RE.test(illustrationId)) {
    throw error(400, 'Invalid illustration id.');
  }

  const supabase = createServerClient(cookies);
  const { data, error: err } = await supabase
    .from('comments')
    .select('id, illustration_id, user_id, content, created_at, updated_at')
    .eq('illustration_id', illustrationId)
    .order('created_at', { ascending: true });

  if (err) {
    console.error('comments list failed:', err);
    return json({ comments: [] });
  }

  if (!data || data.length === 0) {
    return json({ comments: [] });
  }

  // Fetch author profiles for all comment user_ids (skip nulls)
  const userIds = [
    ...new Set(
      data
        .map((c: { user_id: string | null }) => c.user_id)
        .filter((id): id is string => id !== null)
    ),
  ];
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, username')
    .in('id', userIds);

  const profileMap = new Map<string, { username: string }>();
  for (const p of profiles ?? []) {
    profileMap.set(p.id, { username: p.username ?? '' });
  }

  const comments: CommentRow[] = data.map((c: (typeof data)[0]) => {
    const profile = c.user_id ? profileMap.get(c.user_id) : undefined;
    return {
      ...c,
      author_username: profile?.username ?? 'Anonymous',
      author_role: 'user',
    };
  });

  return json({ comments });
};

export const POST: RequestHandler = async ({ request, locals, cookies, getClientAddress }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw error(400, 'Invalid request.');
  }

  const illustrationId = (body as { illustrationId?: unknown })?.illustrationId;
  const content = (body as { content?: unknown })?.content;

  if (typeof illustrationId !== 'string' || !UUID_RE.test(illustrationId)) {
    throw error(400, 'Invalid illustration id.');
  }

  if (typeof content !== 'string') {
    throw error(400, 'Comment content is required.');
  }

  const trimmed = content.trim();
  if (trimmed.length === 0) {
    throw error(400, 'Comment cannot be empty.');
  }
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    throw error(400, 'Comment is too long.');
  }

  // The page was showing a signed-in user but the session has ended: refuse
  // rather than silently posting the comment as anonymous.
  if ((body as { asUser?: unknown })?.asUser === true && !locals.user) {
    throw error(401, 'Sign in required.');
  }

  if (locals.user) enforceRateLimit('userComment', locals.user.id);
  else enforceRateLimit('anonymousComment', addressKey(getClientAddress()));

  const supabase = createServerClient(cookies);
  const insertData: { illustration_id: string; content: string; user_id?: string } = {
    illustration_id: illustrationId,
    content: trimmed,
  };
  if (locals.user) {
    insertData.user_id = locals.user.id;
  }

  const { data, error: err } = await supabase
    .from('comments')
    .insert(insertData)
    .select('id, illustration_id, user_id, content, created_at, updated_at')
    .single();

  if (err?.code === DB_RATE_LIMITED) tooManyRequests();
  if (err) {
    console.error('comment insert failed:', err);
    throw error(400, 'Could not post your comment.');
  }

  const comment: CommentRow = {
    ...data,
    author_username: locals.user?.username ?? 'Anonymous',
    author_role: 'user',
  };

  return json({ comment });
};

export const PUT: RequestHandler = async ({ request, locals, cookies }) => {
  if (!locals.user) {
    throw error(401, 'Sign in required.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw error(400, 'Invalid request.');
  }

  const commentId = (body as { commentId?: unknown })?.commentId;
  const content = (body as { content?: unknown })?.content;

  if (typeof commentId !== 'string' || !UUID_RE.test(commentId)) {
    throw error(400, 'Invalid comment id.');
  }

  if (typeof content !== 'string') {
    throw error(400, 'Comment content is required.');
  }

  const trimmed = content.trim();
  if (trimmed.length === 0) {
    throw error(400, 'Comment cannot be empty.');
  }
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    throw error(400, 'Comment is too long.');
  }

  const supabase = createServerClient(cookies);
  const { data, error: err } = await supabase
    .from('comments')
    .update({ content: trimmed })
    .eq('id', commentId)
    .select('id, illustration_id, user_id, content, created_at, updated_at')
    .single();

  if (err) {
    console.error('comment update failed:', err);
    throw error(400, 'Could not save your edit.');
  }

  return json({ comment: { ...data, author_username: '', author_role: 'user' } });
};

export const DELETE: RequestHandler = async ({ request, locals, cookies }) => {
  if (!locals.user) {
    throw error(401, 'Sign in required.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw error(400, 'Invalid request.');
  }

  const commentId = (body as { commentId?: unknown })?.commentId;

  if (typeof commentId !== 'string' || !UUID_RE.test(commentId)) {
    throw error(400, 'Invalid comment id.');
  }

  const supabase = createServerClient(cookies);
  const { error: err } = await supabase.from('comments').delete().eq('id', commentId);

  if (err) {
    console.error('comment delete failed:', err);
    throw error(400, 'Could not delete this comment.');
  }

  return json({ success: true });
};
