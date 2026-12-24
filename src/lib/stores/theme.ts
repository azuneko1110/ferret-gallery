import { writable } from 'svelte/store';
import { browser } from '$app/environment';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'fg-theme';

// The initial class is set by the inline script in app.html (before paint),
// so here we only read it back.
function current(): Theme {
  return browser && document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function createThemeStore() {
  const { subscribe, set } = writable<Theme>(current());

  function apply(theme: Theme) {
    if (!browser) return;
    const root = document.documentElement;
    root.classList.add('theme-transition');
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // storage unavailable — theme still applies for this visit
    }
    window.setTimeout(() => root.classList.remove('theme-transition'), 300);
    set(theme);
  }

  return {
    subscribe,
    sync: () => set(current()),
    toggle: () => apply(current() === 'dark' ? 'light' : 'dark'),
  };
}

export const theme = createThemeStore();
