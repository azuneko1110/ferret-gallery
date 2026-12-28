import { error } from '@sveltejs/kit';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

interface Limit {
  max: number;
  windowMs: number;
}

const LIMITS = {
  anonymousComment: [
    { max: 3, windowMs: MINUTE },
    { max: 20, windowMs: HOUR },
  ],
  userComment: [{ max: 10, windowMs: MINUTE }],
  rating: [
    { max: 30, windowMs: MINUTE },
    { max: 200, windowMs: HOUR },
  ],
} satisfies Record<string, Limit[]>;

// Kept in memory: the app runs as a single container, and the database has its
// own limits behind this (see the rate-limit migration).
const hits = new Map<string, number[]>();
let nextSweep = 0;

function sweep(now: number) {
  if (now < nextSweep) return;
  nextSweep = now + 5 * MINUTE;
  for (const [key, times] of hits) {
    if (times[times.length - 1] <= now - HOUR) hits.delete(key);
  }
}

/**
 * IPv6 visitors usually control a whole /64, so they are limited per /64
 * rather than per address.
 */
export function addressKey(address: string): string {
  const ip = address.split('%')[0];
  if (!ip.includes(':') || ip.includes('.')) return ip.replace(/^::ffff:/i, '');
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const zeros = ip.includes('::') ? Array(8 - left.length - right.length).fill('0') : [];
  return [...left, ...zeros, ...right]
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(':');
}

export function tooManyRequests(): never {
  throw error(429, 'Too many requests. Please try again later.');
}

/** Counts one action for `key` and responds with 429 once a limit is reached. */
export function enforceRateLimit(action: keyof typeof LIMITS, key: string) {
  const now = Date.now();
  sweep(now);

  const id = `${action}:${key}`;
  const times = (hits.get(id) ?? []).filter((t) => t > now - HOUR);
  for (const { max, windowMs } of LIMITS[action]) {
    if (times.filter((t) => t > now - windowMs).length >= max) tooManyRequests();
  }
  times.push(now);
  hits.set(id, times);
}

/** PostgREST error code raised by the database's own rate-limit triggers. */
export const DB_RATE_LIMITED = 'PT429';
