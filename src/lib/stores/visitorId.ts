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
