# Ferret Gallery

A modern anime-style gallery website for displaying AI-generated illustrations. Built with SvelteKit, TypeScript, and Tailwind CSS.

## Features

- **Gallery** - Search by title/tag, tag filtering, masonry grid, detail modal
- **Artwork detail** (`/artwork/[id]`) - Ratings and comments (anonymous or signed in)
- **Favorites** - Saved illustrations per user
- **Login / Admin** - Supabase Auth; admins manage users, tags and uploads
- **Upload** - Admin image uploads with generated WebP thumbnails/previews
- **Notifications** - Admin notifications for new comments and ratings
- **i18n** - English, German and Simplified Chinese (Paraglide)

## Tech Stack

- SvelteKit (adapter-node) + TypeScript
- Tailwind CSS v3
- Supabase (Postgres, Auth, Storage)
- Paraglide JS for i18n

## Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

## CI checks

```bash
npm ci
npm run lint
npm run format:check
npm test
npm run build  # Generates the Paraglide modules needed for type checking
npm run check
npm audit --omit=dev
```

The tests cover server code and database permissions. Every migration is replayed in an in-memory Postgres, so they need neither Docker nor a Supabase project.

GitHub Actions runs these checks on pull requests, pushes to `main` and manual runs. On pull requests, Prettier also checks changed JS, TypeScript, Svelte, CSS, JSON and YAML files. Run `npx prettier --write <file>` to format an affected file.

### Browser tests

Run `npx playwright install chromium --only-shell` once and `npm run test:e2e` to build and test the production app. Playwright starts the app on 127.0.0.1:4180 with a local Supabase fixture on port 4181. No project credentials are required. The test build goes to `build-e2e/` so it leaves the normal production output intact.

CI retains screenshots and traces from failed tests for seven days. Inspect a trace with `npx playwright show-trace <trace.zip>`.

## Deployment

The app runs as a Docker container on the self-hosted server, behind Caddy.
See `Dockerfile` and `deploy/` (`compose.yaml`, `Caddyfile.ferret-gallery`,
`.env.example`).

## Image variants (thumbnails / previews)

Supabase image transformations are not enabled for this project (the
`/storage/v1/render/image` endpoint returns 403 `FeatureNotEnabled`), so the app
generates its own resized WebP variants with [sharp](https://sharp.pixelplumbing.com/):

- `thumbnail_url` — ~480px wide, used by grids, cards and notifications
- `preview_url` — ~1200px wide, used by the detail views

They are created in `/api/upload-complete` (`src/lib/server/imageVariants.ts`) and
stored next to the original, e.g. `uploads/<name>.thumb.webp` and
`uploads/<name>.preview.webp`. If both variants are missing the site can generate a temporary WebP on demand. The `thumbnail_url` column comes from migration
`20261223120000_add_thumbnail_url_to_illustrations.sql`; apply it before deploying.

### Serving images and checking egress

The browser loads `/media/<artwork-id>/thumb.webp` and `/media/<artwork-id>/preview.webp`.
The Node process caches up to 48 MiB of WebP data for seven days, shares in-flight downloads,
and evicts least recently used entries first. Browsers can also cache each response for seven
days. Image requests skip session and locale lookups. No new volume or environment variable is required.

After deploying, open the same image twice with the browser cache disabled. The second
response should show `X-Image-Cache: HIT`. Restarting the server clears its cache.
Replacements or deletions at the same artwork ID may remain cached until expiry.
Use a new artwork ID for immediate image changes.

The site server now supplies the bandwidth for repeat views. Existing public Storage links
and direct Supabase API clients bypass this cache. Check **Organization → Usage → Cached
Egress** after deployment. In Supabase Logs Explorer, use the following query over the last
24 hours to estimate Storage response bytes separately for originals and variants.
The dashboard is authoritative for billing. Missing content lengths count as zero here.

```sql
select multiIf(
  endsWith(log_attributes['request.path'], '.thumb.webp'), 'thumbnail',
  endsWith(log_attributes['request.path'], '.preview.webp'), 'preview',
  'original'
) as kind, log_attributes['response.headers.cf_cache_status'] as cache_status,
count(*) as requests, sum(toUInt64OrZero(log_attributes['response.headers.content_length'])) as bytes
from logs
where source = 'edge_logs' and log_attributes['request.method'] = 'GET'
  and startsWith(log_attributes['request.path'], '/storage/v1/object/public/illustrations/')
group by kind, cache_status
order by bytes desc
```

### Backfilling existing illustrations

Illustrations uploaded before this change have no stored variants. Generate
them once with the backfill script (Node 22.18+). It needs the **service role
key**; put it in your local, git-ignored `.env` and never commit it:

```bash
# .env
VITE_SUPABASE_URL=https://<project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service role key>
```

```bash
node --env-file=.env scripts/backfill-thumbnails.ts --dry-run
```

```bash
node --env-file=.env scripts/backfill-thumbnails.ts
```

Flags: `--dry-run` (list rows only), `--force` (regenerate every row),
`--limit=N`. The script only touches rows without stored variants by default
and is safe to re-run.

## Project Structure

```
src/
├── hooks.server.ts             # Supabase session per request
├── lib/
│   ├── components/             # ArtworkView, MasonryGrid, ThumbnailCard, ...
│   ├── server/imageVariants.ts # sharp-based thumbnail/preview generation
│   ├── stores/                 # favorites, search, theme, visitorId
│   ├── supabase/               # server and admin clients
│   └── utils/imageUrl.ts
├── routes/
│   ├── gallery/  artwork/[id]/  favorites/  notifications/
│   ├── login/  logout/  admin/  upload/
│   └── api/                    # comments, ratings, favorites, uploads, ...
└── app.css
messages/                       # i18n strings (en, de, zh-CN)
supabase/migrations/            # database schema
scripts/backfill-thumbnails.ts
deploy/                         # production compose + Caddy config
```
