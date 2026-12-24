import { writable } from 'svelte/store';

// Gallery search text. The input lives in the sticky header so it stays
// reachable while scrolling; the gallery page reads it to filter.
export const gallerySearch = writable('');
