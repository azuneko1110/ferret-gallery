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
