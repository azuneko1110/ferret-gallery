import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { ADMIN, ALICE, ART, DENIED, OTHER_ART, TestDatabase } from './database';
let db: TestDatabase;
beforeAll(async () => {
  db = await TestDatabase.create();
});
beforeEach(async () => {
  await db.begin();
  await db.asOwner("UPDATE illustrations SET tags=ARRAY['sky','cats','cat','blue','kitten']");
});
afterEach(() => db.rollback());
afterAll(() => db?.close());
const merge = "SELECT admin_merge_tags(ARRAY['cats','kitten'],'cat') AS n";
it('restricts both operations to admins', async () => {
  for (const sql of [merge, 'select admin_tag_works()']) {
    await expect(db.asAnon(sql)).rejects.toMatchObject(DENIED);
    await expect(db.as(ALICE, sql)).rejects.toMatchObject(DENIED);
  }
});
it('updates every match once, preserving order and deduplicating', async () => {
  await db.asOwner(`INSERT INTO illustrations(title,storage_path,tags)
 SELECT 'art', n::text, ARRAY['cats'] FROM generate_series(1,1001) n`);
  expect(await db.as(ADMIN, "SELECT jsonb_array_length(admin_tag_works()->'cats') AS n")).toEqual([
    { n: 1003 },
  ]);
  expect(await db.as(ADMIN, merge)).toEqual([{ n: 1003 }]);
  expect(await db.as(ADMIN, merge)).toEqual([{ n: 0 }]);
  expect(await db.asOwner('select tags from illustrations where id=$1', [ART])).toEqual([
    { tags: ['sky', 'cat', 'blue'] },
  ]);
});
it('rolls back the entire merge when one artwork rejects the change', async () => {
  await db.asOwner(
    `ALTER TABLE illustrations ADD CONSTRAINT keep_source CHECK (id <> '${OTHER_ART}' OR 'cats' = ANY(tags))`
  );
  await expect(db.as(ADMIN, merge)).rejects.toMatchObject({ code: '23514' });
  expect(
    await db.asOwner("select count(*) as n from illustrations where 'cats'=any(tags)")
  ).toEqual([{ n: 2 }]);
});
