import type { LayoutServerLoad } from './$types';
import { createServerClient } from '$lib/supabase/server';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
  let unreadNotifications = 0;

  if (locals.user && locals.role === 'admin') {
    const supabase = createServerClient(cookies);
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', locals.user.id)
      .eq('is_read', false);

    unreadNotifications = count ?? 0;
  }

  return {
    user: locals.user,
    role: locals.role,
    unreadNotifications,
  };
};
