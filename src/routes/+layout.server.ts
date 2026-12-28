import { limitedRead } from '$lib/server/timeLimit';
import type { LayoutServerLoad } from './$types';
import { createServerClient } from '$lib/supabase/server';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
  let unreadNotifications = 0;

  if (locals.user && locals.role === 'admin') {
    const supabase = createServerClient(cookies);
    const result = await limitedRead((signal) =>
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', locals.user.id)
        .eq('is_read', false)
        .abortSignal(signal)
    );

    unreadNotifications = result?.count ?? 0;
  }

  return {
    user: locals.user,
    role: locals.role,
    unreadNotifications,
  };
};
