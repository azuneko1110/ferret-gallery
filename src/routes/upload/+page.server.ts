import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { createServerClient } from '$lib/supabase/server';

export const load: PageServerLoad = async ({ locals, cookies }) => {
  if (!locals.user || locals.role !== 'admin') {
    throw redirect(302, '/');
  }

  const { data } = await createServerClient(cookies).from('illustrations').select('tags');
  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    for (const t of (row.tags as string[] | null) ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  }

  return {
    existingTags: [...counts]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)),
  };
};
