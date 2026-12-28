import { createClient, type Session, type User } from '@supabase/supabase-js';
import type { Cookies } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { createServerClient } from '$lib/supabase/server';

export const ACCESS_COOKIE = 'sb-access-token';
export const REFRESH_COOKIE = 'sb-refresh-token';

const REFRESH_MAX_AGE = 60 * 60 * 24 * 30;
/** Drop the access cookie a little early, so an expiring token is never used. */
const EXPIRY_MARGIN = 60;
/** How long a refresh result is shared with requests still sending the old cookie. */
const REUSE_MS = 10_000;
/** How long a page waits for Supabase Auth before it renders as signed out. */
const MAX_WAIT_MS = 4_000;

const cookieOptions = { path: '/', sameSite: 'lax', httpOnly: true, secure: !dev } as const;

export function setSessionCookies(cookies: Cookies, session: Session) {
  cookies.set(ACCESS_COOKIE, session.access_token, {
    ...cookieOptions,
    maxAge: Math.max(session.expires_in - EXPIRY_MARGIN, EXPIRY_MARGIN),
  });
  cookies.set(REFRESH_COOKIE, session.refresh_token, {
    ...cookieOptions,
    maxAge: REFRESH_MAX_AGE,
  });
}

export function clearSessionCookies(cookies: Cookies) {
  cookies.delete(ACCESS_COOKIE, { path: '/' });
  cookies.delete(REFRESH_COOKIE, { path: '/' });
}

function isRejected(status: number | undefined) {
  return status !== undefined && status >= 400 && status < 500 && status !== 429;
}

/** Resolves to null when `work` takes too long. The work itself carries on. */
async function withinLimit<T>(work: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), MAX_WAIT_MS);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

type RefreshResult = { session: Session | null; rejected: boolean };

// Refresh tokens are single-use, and a page often sends several requests at
// once, so requests carrying the same token share one refresh.
const refreshes = new Map<string, Promise<RefreshResult>>();

function refresh(token: string): Promise<RefreshResult> {
  const pending = refreshes.get(token);
  if (pending) return pending;

  const result = (async () => {
    const supabase = createClient(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_ANON_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    const { data, error } = await supabase.auth.refreshSession({ refresh_token: token });
    if (error) console.error('Session refresh failed:', error.message);
    return { session: data.session, rejected: isRejected(error?.status) };
  })();

  refreshes.set(token, result);
  const forget = () => refreshes.delete(token);
  result.then(({ session }) => {
    if (session) setTimeout(forget, REUSE_MS);
    else forget();
  }, forget);
  return result;
}

/**
 * Returns the signed-in user, renewing the session when the access token is
 * missing or no longer accepted. Cookies are only cleared when Supabase rejects
 * the session, not when it is temporarily unreachable.
 *
 * supabase-js retries a failed refresh for up to 30 seconds, so the wait is
 * limited here. A refresh is not aborted, because its token may already have been
 * used up; if it succeeds late, the next request picks up the result.
 */
export async function getSessionUser(cookies: Cookies): Promise<User | null> {
  const accessToken = cookies.get(ACCESS_COOKIE);
  if (accessToken) {
    const result = await withinLimit(createServerClient(cookies).auth.getUser(accessToken));
    if (!result) return null;
    const { data, error } = result;
    if (data.user && !error) return data.user;
    if (!isRejected(error?.status)) return null;
  }

  const refreshToken = cookies.get(REFRESH_COOKIE);
  if (refreshToken) {
    const result = await withinLimit(refresh(refreshToken));
    if (!result) return null;
    const { session, rejected } = result;
    if (session) {
      setSessionCookies(cookies, session);
      return session.user;
    }
    if (!rejected) return null;
  }

  if (accessToken || refreshToken) clearSessionCookies(cookies);
  return null;
}
