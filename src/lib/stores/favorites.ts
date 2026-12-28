import { writable } from 'svelte/store';
import { browser } from '$app/environment';

function createFavoritesStore() {
  const { subscribe, set, update } = writable<string[]>([]);

  const pending = new Set<string>();
  let loading: Set<string> | undefined;
  function seed(ids: string[]) {
    loading = undefined;
    set(ids);
  }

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
      // Preserve writes overlapping this read, including ones already in flight.
      const touched = new Set(pending);
      loading = touched;
      try {
        const res = await fetch('/api/favorites');
        if (!res.ok) return;
        const body = await res.json();
        if (loading !== touched || !Array.isArray(body?.favorites)) return;
        const ids = new Set<string>(body.favorites);
        const local = new Set(current());
        for (const id of touched) {
          if (local.has(id)) ids.add(id);
          else ids.delete(id);
        }
        set([...ids]);
      } catch (err) {
        console.error('Could not load favourites:', err);
      } finally {
        if (loading === touched) loading = undefined;
      }
    },
    /** Replaces the list with ids already loaded by a page. */
    seed,
    reset: () => seed([]),
    /** Resolves to false when the server refused and the change was rolled back. */
    toggle: async (id: string): Promise<boolean> => {
      if (!browser || pending.has(id)) return false;
      pending.add(id);
      loading?.add(id);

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
      } finally {
        pending.delete(id);
      }
    },
    isFavorite: (id: string) => current().includes(id),
  };
}

export const favorites = createFavoritesStore();
