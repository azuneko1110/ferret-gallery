import { writable } from 'svelte/store';
import { browser } from '$app/environment';

function createFavoritesStore() {
  const { subscribe, set, update } = writable<string[]>([]);

  function current(): string[] {
    let value: string[] = [];
    subscribe((favs) => {
      value = favs;
    })();
    return value;
  }

  return {
    subscribe,
    init: async () => {
      if (!browser) return;
      try {
        const res = await fetch('/api/favorites');
        if (!res.ok) return;
        const body = await res.json();
        set(Array.isArray(body?.favorites) ? body.favorites : []);
      } catch (err) {
        console.error('Could not load favourites:', err);
      }
    },
    /** Replaces the list with ids already loaded by a page. */
    seed: (ids: string[]) => set(ids),
    reset: () => set([]),
    /** Resolves to false when the server refused and the change was rolled back. */
    toggle: async (id: string): Promise<boolean> => {
      if (!browser) return false;

      const isCurrentlyFavorite = current().includes(id);

      // Optimistic update, rolled back if the server refuses.
      if (isCurrentlyFavorite) {
        update((favs) => favs.filter((f) => f !== id));
      } else {
        update((favs) => [...favs, id]);
      }

      try {
        const res = await fetch('/api/favorites', {
          method: isCurrentlyFavorite ? 'DELETE' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ illustrationId: id }),
        });

        if (!res.ok) throw new Error('request failed');
        return true;
      } catch (err) {
        console.error('Could not update favourites:', err);
        if (isCurrentlyFavorite) {
          update((favs) => (favs.includes(id) ? favs : [...favs, id]));
        } else {
          update((favs) => favs.filter((f) => f !== id));
        }
        return false;
      }
    },
    isFavorite: (id: string) => current().includes(id),
  };
}

export const favorites = createFavoritesStore();
