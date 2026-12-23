import { paraglideMiddleware } from '$lib/paraglide/server';
import { createServerClient } from '$lib/supabase/server';
import type { Handle } from '@sveltejs/kit';

export const handle: Handle = async ({ event, resolve }) => {
  const supabase = createServerClient(event.cookies);
  const sessionCookie = event.cookies.get('sb-access-token');

  let userInfo = null;
  let role: 'user' | 'admin' | null = null;

  if (sessionCookie) {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(sessionCookie);

    if (user && !error) {
      const [{ data: roleData }, { data: profileData }] = await Promise.all([
        supabase.rpc('get_user_role'),
        supabase.from('profiles').select('username').eq('id', user.id).maybeSingle(),
      ]);

      userInfo = {
        id: user.id,
        email: user.email ?? '',
        username: profileData?.username ?? user.email?.split('@')[0] ?? '',
      };
      role = (roleData as string) ?? 'user';
    }
  }

  event.locals.user = userInfo;
  event.locals.role = role;

  // Default first-time visitors to Chinese when no locale preference exists yet.
  // Check the raw cookie header directly, because event.cookies may not reflect
  // cookies set on the client via document.cookie until the next full page load.
  const rawCookieHeader = event.request.headers.get('cookie') ?? '';
  const hasLocaleCookie = rawCookieHeader
    .split('; ')
    .some((c) => c.startsWith('PARAGLIDE_LOCALE='));

  if (!hasLocaleCookie) {
    const headers = new Headers(event.request.headers);
    headers.set(
      'cookie',
      rawCookieHeader ? `${rawCookieHeader}; PARAGLIDE_LOCALE=zh-CN` : 'PARAGLIDE_LOCALE=zh-CN',
    );
    event.request = new Request(event.request, { headers });
    event.cookies.set('PARAGLIDE_LOCALE', 'zh-CN', { path: '/', maxAge: 34560000, httpOnly: false });
  }

  return paraglideMiddleware(event.request, ({ request, locale }) => {
    event.request = request;

    return resolve(event, {
      transformPageChunk: ({ html }) => {
        return html.replace('%lang%', locale);
      },
    });
  });
};
