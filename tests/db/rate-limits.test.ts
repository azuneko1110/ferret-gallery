import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { ALICE, ART, BOB, OTHER_ART, RATE_LIMITED, TestDatabase } from './database';

let db: TestDatabase;
beforeAll(async () => {
  db = await TestDatabase.create();
});
afterAll(() => db?.close());
beforeEach(() => db.begin());
afterEach(() => db.rollback());

/** Adds rows of a given age without going through the limits. */
const seed = async (table: 'comments' | 'ratings', count: number, artwork: string, age: string) => {
  const [columns, values] =
    table === 'comments'
      ? ['content', `'x'`]
      : ['rating, anonymous_visitor_id', '3, gen_random_uuid()'];
  await db.asOwner(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
  await db.asOwner(
    `INSERT INTO ${table} (illustration_id, created_at, ${columns})
     SELECT $1, now() - $2::interval, ${values} FROM generate_series(1, $3::int)`,
    [artwork, age, count]
  );
  await db.asOwner(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
};

const comment = (artwork = ART) =>
  db.asAnon(`INSERT INTO comments (illustration_id, content) VALUES ($1, 'x')`, [artwork]);
const userComment = (user: string) =>
  db.as(user, `INSERT INTO comments (illustration_id, content, user_id) VALUES ($1, 'x', $2)`, [
    ART,
    user,
  ]);
const rate = (artwork = ART, visitor: string = randomUUID()) =>
  db.asAnon('SELECT rate_illustration_anonymously($1, $2, 5)', [artwork, visitor]);

it('allows 10 anonymous comments per artwork in 10 minutes', async () => {
  for (let i = 0; i < 10; i++) await comment();
  await expect(comment()).rejects.toMatchObject(RATE_LIMITED);
  await comment(OTHER_ART);
  await userComment(ALICE);
});

it('allows 60 anonymous comments per hour across the site', async () => {
  await seed('comments', 59, ART, '30 minutes');
  await comment(OTHER_ART);
  await expect(comment(OTHER_ART)).rejects.toMatchObject(RATE_LIMITED);
});

it('stops counting comments once the window has passed', async () => {
  await seed('comments', 100, ART, '61 minutes');
  await comment();
});

it('allows 10 comments per minute for each user', async () => {
  for (let i = 0; i < 10; i++) await userComment(ALICE);
  await expect(userComment(ALICE)).rejects.toMatchObject(RATE_LIMITED);
  await userComment(BOB);
});

it('allows 30 new anonymous ratings per artwork per hour, and changing an old one', async () => {
  const visitor = randomUUID();
  await rate(ART, visitor);
  await seed('ratings', 29, ART, '30 minutes');
  await expect(rate()).rejects.toMatchObject(RATE_LIMITED);
  await rate(ART, visitor);
  await db.as(ALICE, 'SELECT rate_illustration_as_user($1, 5)', [ART]);
});

it('allows 300 new anonymous ratings per hour across the site', async () => {
  await seed('ratings', 299, ART, '30 minutes');
  await rate(OTHER_ART);
  await expect(rate(OTHER_ART)).rejects.toMatchObject(RATE_LIMITED);
});
