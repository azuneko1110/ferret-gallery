import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createServerClient } from '$lib/supabase/server';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function readIllustrationId(request: Request): Promise<string> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw error(400, 'Invalid request.');
  }

  const id = (body as { illustrationId?: unknown })?.illustrationId;
  if (typeof id !== 'string' || !UUID_RE.test(id)) {
    throw error(400, 'Invalid request.');
  }
  return id;
}

export const GET: RequestHandler = async ({ locals, cookies }) => {
  if (!locals.user) {
    return json({ favorites: [] });
  }

  const supabase = createServerClient(cookies);
  const { data, error: err } = await supabase
    .from('favorites')
    .select('illustration_id');

  if (err) {
    console.error('favorites list failed:', err);
    return json({ favorites: [] });
  }

  return json({
    favorites: (data ?? []).map(
      (f: { illustration_id: string }) => f.illustration_id,
    ),
  });
};

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  if (!locals.user) {
    throw error(401, 'Sign in required.');
  }

  const illustrationId = await readIllustrationId(request);
  const supabase = createServerClient(cookies);

  // user_id defaults to auth.uid() in the database, and the insert policy
  // re-checks it, so the caller cannot write a favourite for anyone else.
  const { error: err } = await supabase
    .from('favorites')
    .insert({ illustration_id: illustrationId });

  if (err && err.code !== '23505') {
    console.error('favorite add failed:', err);
    throw error(400, 'Could not save this favourite.');
  }

  return json({ success: true });
};

export const DELETE: RequestHandler = async ({ request, locals, cookies }) => {
  if (!locals.user) {
    throw error(401, 'Sign in required.');
  }

  const illustrationId = await readIllustrationId(request);
  const supabase = createServerClient(cookies);

  const { error: err } = await supabase
    .from('favorites')
    .delete()
    .eq('illustration_id', illustrationId);

  if (err) {
    console.error('favorite remove failed:', err);
    throw error(400, 'Could not remove this favourite.');
  }

  return json({ success: true });
};
