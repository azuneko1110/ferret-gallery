# Project memory

## Product intent & audience

- Artwork/gallery web app built with SvelteKit (Node.js runtime).
- Users browse a gallery, open preview modals, and view artwork detail pages at `/artwork/[id]`.

## Brand personality & voice

- Minimalist monochrome UI; preserve across changes.

## Visual design & UX direction

- Minimalist monochrome aesthetic.
- Progressive image loading pattern: thumbnail/placeholder first, async high-res load, subtle loading indicator, fade-in after load+decode, no layout shifts, preserve aspect ratio.
- `ProgressiveImage.svelte` is the shared component implementing this; used in `/gallery`, Gallery Preview Modal, and `/artwork/[id]`.
- Gallery modal should close smoothly when navigating to artwork detail; avoid blank gaps and artificial delays.

## Decisions, constraints & rationale

- SSR must remain enabled globally and per-route; do not disable SSR as a workaround.
- Browser-only APIs (`new Image()`, `window`, `document`) must never run during SSR; gate via `onMount()` and/or `$app/environment` `browser`.
- Do not modify API or database schema.
- Prefer minimal, targeted fixes; avoid changing unrelated functionality.
- In-app navigation (not full page reloads) used for modal "View Details" to avoid forcing fresh SSR and to keep modal close + navigation smooth.
- Prevent duplicate image requests, unnecessary reloads, and memory leaks after hydration.

## Open questions & assumptions

- Five test scenarios (direct open, refresh, modal→detail, prev/next, repeated modal open/close) not yet verified in-browser by the assistant; user to confirm on live site.
- No explicit `.bolt/prompt` authoritative instructions exist yet.