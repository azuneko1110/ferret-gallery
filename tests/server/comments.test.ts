import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from '../../src/routes/api/comments/+server';
import { fakeCookies, jsonResponse } from './fakes';

const ART = '00000000-0000-4000-8000-000000000001';
const USER = { id: '00000000-0000-4000-8000-00000000000a', email: '', username: 'alice' };

let inserted: Record<string, unknown>[];
let insertResponse: (row: Record<string, unknown>) => Response;

beforeEach(() => {
  inserted = [];
  insertResponse = (row) => jsonResponse({ id: 'comment-1', user_id: null, ...row }, 201);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (_: unknown, init?: RequestInit) => {
    const row = JSON.parse(String(init?.body));
    inserted.push(row);
    return insertResponse(row);
  });
});

const post = (
  body: object,
  { user = null as typeof USER | null, ip = crypto.randomUUID() as string } = {}
) =>
  POST({
    request: new Request('http://localhost/api/comments', {
      method: 'POST',
      body: JSON.stringify({ illustrationId: ART, content: 'hi', ...body }),
    }),
    locals: { user, role: user ? 'user' : null },
    cookies: fakeCookies().cookies,
    getClientAddress: () => ip,
  } as unknown as Parameters<typeof POST>[0]);

it('posts anonymously for visitors and under the account for users', async () => {
  await post({ asUser: false });
  await post({ asUser: true }, { user: USER });
  expect(inserted).toEqual([
    { illustration_id: ART, content: 'hi' },
    { illustration_id: ART, content: 'hi', user_id: USER.id },
  ]);
});

it('refuses instead of posting anonymously when the session has ended', async () => {
  await expect(post({ asUser: true })).rejects.toMatchObject({ status: 401 });
  expect(inserted).toEqual([]);
});

it('never trusts a user id sent by the client', async () => {
  await post({ user_id: USER.id, userId: USER.id });
  expect(inserted[0]).not.toHaveProperty('user_id');
});

it('limits visitors by address', async () => {
  for (let i = 0; i < 3; i++) await post({}, { ip: '203.0.113.7' });
  await expect(post({}, { ip: '203.0.113.7' })).rejects.toMatchObject({ status: 429 });
  expect(inserted).toHaveLength(3);
  await post({}, { ip: '203.0.113.8' });
});

it('passes on a limit reached in the database', async () => {
  insertResponse = () => jsonResponse({ code: 'PT429', message: 'too many comments' }, 429);
  await expect(post({})).rejects.toMatchObject({ status: 429 });
});
