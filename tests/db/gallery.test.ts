import { afterAll, beforeAll, it, expect } from 'vitest';
import { ART, TestDatabase, ALICE } from './database';

let db: TestDatabase;
beforeAll(async () => {
  db = await TestDatabase.create();
  await db.begin();
  await db.asOwner(`INSERT INTO illustrations(title,storage_path,tags,created_at)
 SELECT 'Item '||n,'uploads/'||n,ARRAY['Cat',CASE WHEN n=1 THEN 'Rare' ELSE 'Other' END],now()+n*interval '1 minute'
 FROM generate_series(1,1050) n`);
  await db.as(ALICE, 'select rate_illustration_as_user($1,5)', [ART]);
});
afterAll(() => db?.close());
async function page(offset = 0, sort = 'newest', q = '', tags: string[] = []) {
  const [row] = await db.asAnon('select gallery_page($1,$2,$3,$4,$5,$6) as result', [
    q,
    tags,
    sort,
    'seed',
    offset,
    offset === 0,
  ]);
  return row.result as {
    images: { id: string; title: string }[];
    total: number;
    tagCounts: Record<string, number>;
  };
}
it('pages across the API limit and returns global tag counts', async () => {
  const first = await page();
  expect(first.images).toHaveLength(40);
  expect(first.images[0].title).toBe('Item 1050');
  expect(first.total).toBe(1052);
  expect(first.tagCounts).toEqual({ Rare: 1, Cat: 1050, Other: 1049 });
  expect((await page(1040)).images).toHaveLength(12);
});
it('searches literal text and intersects tags before pagination', async () => {
  expect((await page(0, 'newest', 'rAre', ['Cat', 'Rare'])).images).toMatchObject([
    { title: 'Item 1' },
  ]);
  expect((await page(0, 'newest', 'ITEM 1050')).total).toBe(1);
  expect((await page(0, 'newest', '%')).total).toBe(0);
});
it('sorts across all pages and keeps a seeded shuffle stable', async () => {
  expect((await page(0, 'top')).images[0].id).toBe(ART);
  const first = await page(0, 'random');
  expect(await page(0, 'random')).toEqual(first);
  expect(
    new Set([...first.images, ...(await page(40, 'random')).images].map((i) => i.id)).size
  ).toBe(80);
});
