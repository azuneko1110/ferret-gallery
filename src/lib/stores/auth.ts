import { writable } from 'svelte/store';
import { browser } from '$app/environment';

export interface AuthUser {
  id: string;
  email: string;
  role: 'user' | 'admin' | null;
}

function createAuthStore() {
  const { subscribe, set } = writable<AuthUser | null>(null);

  return {
    subscribe,
    set,
    reset: () => set(null),
  };
}

export const auth = createAuthStore();
