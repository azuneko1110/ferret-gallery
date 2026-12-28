import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ACCESS_COOKIE, getSessionUser, REFRESH_COOKIE } from '$lib/server/session';
import { fakeCookies, jsonResponse } from './fakes';

const USER = { id: 'user-1', email: 'alice@ferretgallery.local', aud: 'authenticated' };

/** What the fake Supabase Auth server accepts. */
let validAccess: string;
let validRefresh: string;
let outage: 'none' | '503' | 'network' | 'hanging';
let refreshCalls: number;
/** Lets a request that hangs go through. */
let recover: () => void;

beforeEach(() => {
  // Unique per test: refresh results are shared for a while by token.
  const id = crypto.randomUUID();
  validAccess = `access-${id}`;
  validRefresh = `refresh-${id}`;
  outage = 'none';
  refreshCalls = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (outage === 'hanging') await new Promise<void>((resolve) => (recover = resolve));
    if (outage === 'network') throw new TypeError('fetch failed');
    if (outage === '503') return jsonResponse({ msg: 'unavailable' }, 503);

    if (url.pathname === '/auth/v1/user') {
      const token = new Headers(init?.headers).get('authorization');
      return token === `Bearer ${validAccess}`
        ? jsonResponse(USER)
        : jsonResponse({ error_code: 'bad_jwt', msg: 'invalid JWT' }, 403);
    }
    if (url.pathname === '/auth/v1/token') {
      refreshCalls += 1;
      const { refresh_token } = JSON.parse(String(init?.body));
      if (refresh_token !== validRefresh) {
        return jsonResponse({ error_code: 'refresh_token_not_found', msg: 'invalid' }, 400);
      }
      validAccess = 'renewed-access';
      validRefresh = 'renewed-refresh';
      return jsonResponse({
        access_token: validAccess,
        refresh_token: validRefresh,
        token_type: 'bearer',
        expires_in: 3600,
        user: USER,
      });
    }
    throw new Error(`Unexpected request to ${url}`);
  });
});

afterEach(() => {
  vi.useRealTimers();
});

it('returns nobody for a visitor without cookies', async () => {
  const { cookies } = fakeCookies();
  expect(await getSessionUser(cookies)).toBeNull();
  expect(refreshCalls).toBe(0);
});

it('accepts a valid access token without renewing it', async () => {
  const { cookies } = fakeCookies({ [ACCESS_COOKIE]: validAccess, [REFRESH_COOKIE]: validRefresh });
  expect(await getSessionUser(cookies)).toMatchObject({ id: USER.id });
  expect(refreshCalls).toBe(0);
});

it.each([
  ['has expired from the browser', {}],
  ['is no longer accepted', { [ACCESS_COOKIE]: 'stale' }],
])('renews the session when the access token %s', async (_, access) => {
  const { cookies, jar } = fakeCookies({ ...access, [REFRESH_COOKIE]: validRefresh });
  expect(await getSessionUser(cookies)).toMatchObject({ id: USER.id });
  expect(jar.get(ACCESS_COOKIE)).toBe('renewed-access');
  expect(jar.get(REFRESH_COOKIE)).toBe('renewed-refresh');
});

it('renews once when several requests arrive together', async () => {
  const token = validRefresh;
  const users = await Promise.all(
    [1, 2, 3, 4].map(() => getSessionUser(fakeCookies({ [REFRESH_COOKIE]: token }).cookies))
  );
  expect(users.map((user) => user?.id)).toEqual(Array(4).fill(USER.id));
  expect(refreshCalls).toBe(1);
});

it('clears the cookies when the session was revoked', async () => {
  const { cookies, jar } = fakeCookies({ [ACCESS_COOKIE]: 'stale', [REFRESH_COOKIE]: 'revoked' });
  expect(await getSessionUser(cookies)).toBeNull();
  expect(jar.size).toBe(0);
});

it.each(['503', 'network', 'hanging'] as const)(
  'gives up within 5 seconds but keeps the cookies when Supabase is unreachable (%s)',
  async (kind) => {
    outage = kind;
    vi.useFakeTimers();
    for (const access of [{}, { [ACCESS_COOKIE]: validAccess }]) {
      const { cookies, jar } = fakeCookies({ ...access, [REFRESH_COOKIE]: validRefresh });
      const settled = vi.fn();
      void getSessionUser(cookies).then(settled);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(settled).toHaveBeenCalledExactlyOnceWith(null);
      expect(jar.get(REFRESH_COOKIE)).toBe(validRefresh);
    }
  }
);

it('uses a refresh that finishes after the page stopped waiting', async () => {
  outage = 'hanging';
  vi.useFakeTimers();
  const token = validRefresh;
  const first = getSessionUser(fakeCookies({ [REFRESH_COOKIE]: token }).cookies);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(await first).toBeNull();

  recover();
  const { cookies, jar } = fakeCookies({ [REFRESH_COOKIE]: token });
  expect(await getSessionUser(cookies)).toMatchObject({ id: USER.id });
  expect(jar.get(REFRESH_COOKIE)).toBe('renewed-refresh');
  expect(refreshCalls).toBe(1);
});
