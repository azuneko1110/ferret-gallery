import type { LayoutLoad } from './$types';
import { getLocale } from '$lib/paraglide/runtime';

export const load: LayoutLoad = async ({ data }) => {
  return {
    locale: getLocale(),
    user: data?.user ?? null,
    role: data?.role ?? null,
    unreadNotifications: data?.unreadNotifications ?? 0,
  };
};
