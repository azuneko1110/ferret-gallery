# Ferret Gallery

A modern anime-style gallery website for displaying AI-generated illustrations. Built with SvelteKit, TypeScript, and Tailwind CSS.

## Features

- **Home Page** - Hero section with auto-scrolling carousel of featured illustrations
- **Gallery Page** - Search by title/tag, tag filtering, responsive grid, detail modal
- **Favorites Page** - View favorited illustrations (stored in localStorage)
- **Login Page** - Placeholder for future authentication
- **Upload Page** - Placeholder for admin image uploads

## Tech Stack

- SvelteKit
- TypeScript
- Tailwind CSS v3
- Dark theme with modern design

## Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

## Image variants (thumbnails / previews)

Supabase image transformations are not enabled for this project (the
`/storage/v1/render/image` endpoint returns 403 `FeatureNotEnabled`), so the app
generates its own resized WebP variants with [sharp](https://sharp.pixelplumbing.com/):

- `thumbnail_url` — ~480px wide, used by grids, cards and notifications
- `preview_url` — ~1200px wide, used by the detail views

They are created in `/api/upload-complete` (`src/lib/server/imageVariants.ts`) and
stored next to the original, e.g. `uploads/<name>.thumb.webp` and
`uploads/<name>.preview.webp`. If a variant is missing the UI falls back to the
original image. The `thumbnail_url` column comes from migration
`20261223120000_add_thumbnail_url_to_illustrations.sql`; apply it before deploying.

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
├── lib/
│   ├── data/
│   │   └── illustrations.ts    # Mock data for illustrations
│   └── stores/
│       └── favorites.ts        # Favorites store with localStorage
├── routes/
│   ├── +layout.svelte          # Shared layout with navigation
│   ├── +page.svelte            # Home page
│   ├── gallery/+page.svelte    # Gallery page
│   ├── favorites/+page.svelte # Favorites page
│   ├── login/+page.svelte      # Login page
│   └── upload/+page.svelte     # Upload page
└── app.css                     # Global styles with Tailwind
```

## Future Enhancements

- Real authentication (Supabase)
- Database integration (Supabase)
- Image upload functionality
- User accounts and profiles
