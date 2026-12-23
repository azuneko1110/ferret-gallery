import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createServerClient } from '$lib/supabase/server';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GET: RequestHandler = async ({ url, cookies }) => {
  const idsParam = url.searchParams.get('ids');
  if (!idsParam) {
    return json({ counts: {} });
  }

  const ids = idsParam.split(',').filter((id) => UUID_RE.test(id));
  if (ids.length === 0) {
    return json({ counts: {} });
  }

  const supabase = createServerClient(cookies);
  const { data, error: err } = await supabase
    .from('comments')
    .select('illustration_id')
    .in('illustration_id', ids);

  if (err) {
    console.error('comment counts failed:', err);
    return json({ counts: {} });
  }

  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    const id = (row as { illustration_id: string }).illustration_id;
    counts[id] = (counts[id] ?? 0) + 1;
  }

  return json({ counts });
};
