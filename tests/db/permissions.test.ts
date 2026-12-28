import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, ALICE, ART, BOB, DENIED, OTHER_ART, TestDatabase } from './database';

let db: TestDatabase;
beforeAll(async () => {
  db = await TestDatabase.create();
});
afterAll(() => db?.close());
beforeEach(() => db.begin());
afterEach(() => db.rollback());

const addComment = async (userId: string | null, content = 'hello') => {
  const [row] = await db.asOwner(
    'INSERT INTO comments (illustration_id, user_id, content) VALUES ($1, $2, $3) RETURNING id',
    [ART, userId, content]
  );
  return row.id as string;
};

describe('profiles', () => {
  it.each(['email', 'role'])('hides %s from visitors and signed-in users', async (column) => {
    await addComment(ALICE);
    await expect(db.asAnon(`SELECT ${column} FROM profiles`)).rejects.toMatchObject(DENIED);
    await expect(db.as(ALICE, `SELECT ${column} FROM profiles`)).rejects.toMatchObject(DENIED);
  });

  it('shows visitors only the usernames of people who commented', async () => {
    await addComment(ALICE);
    expect(await db.asAnon('SELECT username FROM profiles')).toEqual([{ username: 'alice' }]);
  });

  it('does not let users change their own role', async () => {
    await expect(
      db.as(ALICE, `UPDATE profiles SET role = 'admin' WHERE id = $1`, [ALICE])
    ).rejects.toMatchObject(DENIED);
    await expect(db.as(ALICE, `SELECT admin_set_user_role($1, 'admin')`, [ALICE])).rejects.toThrow(
      'not authorized'
    );
    await expect(
      db.asAnon(`SELECT admin_set_user_role($1, 'admin')`, [ALICE])
    ).rejects.toMatchObject(DENIED);
    expect(await db.as(ALICE, 'SELECT get_user_role() AS role')).toEqual([{ role: 'user' }]);
  });

  it('lets only admins list accounts and change roles', async () => {
    await expect(db.as(ALICE, 'SELECT * FROM admin_list_profiles()')).rejects.toThrow(
      'not authorized'
    );
    expect(await db.as(ADMIN, 'SELECT * FROM admin_list_profiles()')).toHaveLength(3);

    await db.as(ADMIN, `SELECT admin_set_user_role($1, 'admin')`, [ALICE]);
    expect(await db.as(ALICE, 'SELECT get_user_role() AS role')).toEqual([{ role: 'admin' }]);
  });

  it('does not reveal the login email for a username', async () => {
    const lookup = `SELECT get_login_email_by_username('alice')`;
    await expect(db.asAnon(lookup)).rejects.toMatchObject(DENIED);
    await expect(db.as(BOB, lookup)).rejects.toMatchObject(DENIED);
  });
});

describe('comments', () => {
  const insert = 'INSERT INTO comments (illustration_id, content, user_id) VALUES ($1, $2, $3)';
  const update = `UPDATE comments SET content = 'edited' WHERE id = $1 RETURNING id`;
  const remove = 'DELETE FROM comments WHERE id = $1 RETURNING id';

  it('lets visitors read and post anonymously, but not as somebody else', async () => {
    await db.asAnon(insert, [ART, 'hi', null]);
    expect(await db.asAnon('SELECT content FROM comments')).toEqual([{ content: 'hi' }]);
    await expect(db.asAnon(insert, [ART, 'hi', ALICE])).rejects.toMatchObject(DENIED);
    await expect(db.as(BOB, insert, [ART, 'hi', ALICE])).rejects.toMatchObject(DENIED);
  });

  it('does not let visitors edit or delete', async () => {
    const id = await addComment(null);
    await expect(db.asAnon(update, [id])).rejects.toMatchObject(DENIED);
    await expect(db.asAnon(remove, [id])).rejects.toMatchObject(DENIED);
  });

  it('lets authors edit and delete their own comments', async () => {
    const id = await addComment(ALICE);
    expect(await db.as(ALICE, update, [id])).toHaveLength(1);
    expect(await db.as(ALICE, remove, [id])).toHaveLength(1);
  });

  it("does not let users touch other people's comments", async () => {
    for (const id of [await addComment(ALICE), await addComment(null)]) {
      expect(await db.as(BOB, update, [id])).toEqual([]);
      expect(await db.as(BOB, remove, [id])).toEqual([]);
    }
  });

  it('lets admins delete any comment, including anonymous ones, but not edit them', async () => {
    for (const id of [await addComment(ALICE), await addComment(null)]) {
      expect(await db.as(ADMIN, update, [id])).toEqual([]);
      expect(await db.as(ADMIN, remove, [id])).toHaveLength(1);
    }
  });

  it('protects the author and dates of a comment', async () => {
    const id = await addComment(ALICE);
    await expect(
      db.as(ALICE, 'UPDATE comments SET user_id = $2 WHERE id = $1', [id, BOB])
    ).rejects.toMatchObject(DENIED);
    await expect(
      db.asAnon(
        `INSERT INTO comments (illustration_id, content, created_at) VALUES ($1, 'x', now())`,
        [ART]
      )
    ).rejects.toMatchObject(DENIED);
  });

  it('rejects blank and overlong comments', async () => {
    const violation = { code: '23514' };
    await expect(db.asAnon(insert, [ART, '   ', null])).rejects.toMatchObject(violation);
    await expect(db.asAnon(insert, [ART, 'x'.repeat(2001), null])).rejects.toMatchObject(violation);
  });
});

describe('favorites', () => {
  const add = 'INSERT INTO favorites (illustration_id) VALUES ($1)';
  const total = 'SELECT get_favorite_count($1)::int AS total';

  it('keeps favorites private while everyone sees the same total', async () => {
    await db.as(ALICE, add, [ART]);
    await db.as(BOB, add, [ART]);

    expect(await db.as(ALICE, 'SELECT user_id FROM favorites')).toEqual([{ user_id: ALICE }]);
    expect(await db.asAnon('SELECT * FROM favorites')).toEqual([]);
    expect(await db.asAnon(total, [ART])).toEqual([{ total: 2 }]);
    expect(await db.as(ALICE, total, [ART])).toEqual([{ total: 2 }]);
  });

  it('does not let anyone add or remove favorites for others', async () => {
    await db.as(ALICE, add, [ART]);
    expect(await db.as(BOB, 'DELETE FROM favorites RETURNING id')).toEqual([]);
    await expect(
      db.as(BOB, 'INSERT INTO favorites (illustration_id, user_id) VALUES ($1, $2)', [ART, ALICE])
    ).rejects.toMatchObject(DENIED);
    await expect(db.asAnon(add, [ART])).rejects.toMatchObject(DENIED);
  });
});

describe('ratings', () => {
  const VISITOR = '00000000-0000-4000-8000-0000000000f1';

  it('hides who rated what', async () => {
    await db.asAnon('SELECT rate_illustration_anonymously($1, $2, 4)', [ART, VISITOR]);
    expect(await db.asAnon('SELECT rating FROM ratings')).toEqual([{ rating: 4 }]);
    for (const column of ['user_id', 'anonymous_visitor_id']) {
      await expect(db.asAnon(`SELECT ${column} FROM ratings`)).rejects.toMatchObject(DENIED);
      await expect(db.as(ALICE, `SELECT ${column} FROM ratings`)).rejects.toMatchObject(DENIED);
    }
  });

  it('keeps one rating per person', async () => {
    for (const stars of [2, 5]) {
      await db.asAnon('SELECT rate_illustration_anonymously($1, $2, $3)', [ART, VISITOR, stars]);
      await db.as(ALICE, 'SELECT rate_illustration_as_user($1, $2)', [ART, stars]);
    }
    expect(await db.asAnon('SELECT rating FROM ratings')).toEqual([{ rating: 5 }, { rating: 5 }]);
  });

  it('does not let visitors write to the table directly', async () => {
    await expect(
      db.asAnon('INSERT INTO ratings (illustration_id, rating) VALUES ($1, 5)', [ART])
    ).rejects.toMatchObject(DENIED);
  });
});

describe('artworks and files', () => {
  const insert = `INSERT INTO illustrations (title, storage_path) VALUES ('new', 'uploads/3.png') RETURNING id`;
  const upload = `INSERT INTO storage.objects (bucket_id, name) VALUES ('illustrations', 'uploads/3.png')`;

  it('is readable by everyone', async () => {
    expect(await db.asAnon('SELECT id FROM illustrations')).toHaveLength(2);
  });

  it('can only be changed by admins', async () => {
    await expect(db.asAnon(insert)).rejects.toMatchObject(DENIED);
    await expect(db.as(ALICE, insert)).rejects.toMatchObject(DENIED);
    expect(await db.as(ALICE, `UPDATE illustrations SET title = 'x' RETURNING id`)).toEqual([]);
    expect(await db.as(ALICE, 'DELETE FROM illustrations RETURNING id')).toEqual([]);

    expect(await db.as(ADMIN, insert)).toHaveLength(1);
    expect(await db.as(ADMIN, `UPDATE illustrations SET title = 'x' RETURNING id`)).toHaveLength(3);
  });

  it('only accepts uploads from admins', async () => {
    await expect(db.asAnon(upload)).rejects.toMatchObject(DENIED);
    await expect(db.as(ALICE, upload)).rejects.toMatchObject(DENIED);
    await db.as(ADMIN, upload);
  });

  it('rejects image URLs outside our own storage', async () => {
    for (const column of ['image_url', 'thumbnail_url', 'preview_url']) {
      await expect(
        db.as(ADMIN, `UPDATE illustrations SET ${column} = 'https://evil.example/x.png'`)
      ).rejects.toMatchObject({ code: '23514' });
    }
  });
});

describe('notifications', () => {
  it('tells admins about comments and nobody else', async () => {
    await addComment(ALICE, 'nice work');
    const read = 'SELECT actor_name, comment_preview FROM notifications';

    expect(await db.as(ADMIN, read)).toEqual([
      { actor_name: 'alice', comment_preview: 'nice work' },
    ]);
    expect(await db.as(ALICE, read)).toEqual([]);
    await expect(db.asAnon(read)).rejects.toMatchObject(DENIED);
  });

  it('cannot be forged', async () => {
    await expect(
      db.as(
        ALICE,
        `INSERT INTO notifications (recipient_id, type, illustration_id) VALUES ($1, 'comment', $2)`,
        [ADMIN, ART]
      )
    ).rejects.toMatchObject(DENIED);
  });
});

describe('artwork details and rating summaries', () => {
  it('counts all 1100 votes before API pagination for visitors and members', async () => {
    // Historic votes fall outside the current write limit.
    await db.asOwner(
      `INSERT INTO ratings(illustration_id,anonymous_visitor_id,rating,created_at)
 SELECT $1,gen_random_uuid(),CASE WHEN n<=1000 THEN 1 ELSE 5 END, now()-interval '1 day'
 FROM generate_series(1,1100) n`,
      [ART]
    );
    const summary = 'SELECT * FROM rating_summary(ARRAY[$1]::uuid[])';
    expect(await db.asAnon(summary, [ART])).toEqual([
      { illustration_id: ART, count: 1100, average: '1.4' },
    ]);
    expect(await db.as(ALICE, summary, [OTHER_ART])).toEqual([]);
    const [row] = await db.as(ALICE, 'SELECT artwork_details($1) AS details', [ART]);
    expect(row.details).toMatchObject({ ratingCount: 1100, ratingAverage: 1.4 });
  });
  it('returns public authors, stable neighbours and zero totals without exposing storage paths', async () => {
    await addComment(ALICE);
    await addComment(null);
    const [row] = await db.asAnon('SELECT artwork_details($1) AS details', [ART]);
    expect(row.details).toMatchObject({
      artwork: { id: ART },
      prevId: null,
      nextId: OTHER_ART,
      favoriteCount: 0,
      ratingAverage: 0,
      ratingCount: 0,
      comments: expect.arrayContaining(
        [{ author_username: 'alice' }, { author_username: 'Anonymous' }].map((c) =>
          expect.objectContaining(c)
        )
      ),
    });
    expect(row.details).not.toHaveProperty('artwork.storage_path');
    expect(await db.asAnon('SELECT artwork_details($1) AS details', [BOB])).toEqual([
      { details: null },
    ]);
  });
});
