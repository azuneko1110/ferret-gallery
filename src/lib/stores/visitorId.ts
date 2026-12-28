import { browser } from '$app/environment';

const STORAGE_KEY = 'anonymous_visitor_id';

/**
 * Returns a persistent anonymous visitor UUID stored in localStorage.
 * Generates a new random UUID v4 on first call, then reuses it on
 * subsequent visits. Used to deduplicate anonymous artwork ratings.
 */
export function getVisitorId(): string {
  if (!browser) return '';

  let id = localStorage.getItem(STORAGE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}

/** Only returning voters need a lookup. Storage may be disabled. */
export async function readVisitorRating(
  artworkId: string,
  signal: AbortSignal
): Promise<number | null> {
  try {
    const visitorId = localStorage.getItem(STORAGE_KEY);
    if (!visitorId) return null;
    const query = new URLSearchParams({ ids: artworkId, visitorId });
    const response = await fetch('/api/ratings?' + query, { signal, cache: 'no-store' });
    if (!response.ok) return null;
    const { userRating } = await response.json();
    return Number.isInteger(userRating) && userRating >= 1 && userRating <= 5 ? userRating : null;
  } catch {
    return null;
  }
}
