// Serve the real adapter-node build against a loopback-only Supabase fixture.
import { createServer } from 'node:http';
import { once } from 'node:events';
import sharp from 'sharp';
const storage = 'http://127.0.0.1:4181/storage/v1/object/public/illustrations/uploads/';
const webp = await sharp('static/ferret_logo.png').resize(160).webp().toBuffer();

const works = Array.from({ length: 45 }, (_, i) => ({
  id: '00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'),
  title: i === 44 ? 'Snowfall' : 'Study ' + (i + 1),
  tags: [i === 44 ? 'winter' : 'summer'],
  created_at: new Date(Date.UTC(2026, 1, 1) - i * 1000).toISOString(),
  image_url: storage + i + '.png',
  preview_url: storage + i + '.preview.webp',
  thumbnail_url: storage + i + '.thumb.webp',
  description: null,
}));
const votes = new Map();
const fixture = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname.endsWith('.webp')) {
    res.writeHead(200, { 'Content-Type': 'image/webp' });
    res.end(webp);
    return;
  }
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  const reply = (value, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(value));
  };
  const key = body.p_illustration_id + ':' + body.p_visitor_id;
  switch (url.pathname) {
    case '/rest/v1/illustrations':
      return reply(works.filter((w) => 'eq.' + w.id === url.searchParams.get('id')));
    case '/rest/v1/rpc/gallery_page': {
      const rows = works.filter(
        (w) =>
          [w.title, ...w.tags].some((t) => t.toLowerCase().includes(body.p_query)) &&
          body.p_tags.every((t) => w.tags.includes(t))
      );
      return reply({
        images: rows.slice(body.p_offset, body.p_offset + 40),
        total: rows.length,
        tagCounts: { winter: 1, summer: 44 },
      });
    }
    case '/rest/v1/rpc/rating_summary':
      return reply(works.map((w) => ({ illustration_id: w.id, average: 4, count: 1 })));
    case '/rest/v1/rpc/artwork_details': {
      const i = works.findIndex((w) => w.id === body.p_id);
      return reply(
        i < 0
          ? null
          : {
              artwork: works[i],
              prevId: works[i + 1]?.id ?? null,
              nextId: works[i - 1]?.id ?? null,
              comments: [],
              favoriteCount: 0,
              ratingCount: 1,
              ratingAverage: 4,
            }
      );
    }
    case '/rest/v1/rpc/rate_illustration_anonymously':
      votes.set(key, body.p_rating);
      return reply(body.p_rating);
    case '/rest/v1/rpc/get_anonymous_rating':
      return reply(votes.get(key) ?? null);
    case '/auth/v1/token':
      return reply({ error: 'invalid_grant', message: 'Invalid credentials' }, 400);
    default:
      return reply({ message: 'Unknown fixture route' }, 404);
  }
});
fixture.listen(4181, '127.0.0.1');
await once(fixture, 'listening');
await import('../build-e2e/index.js');
