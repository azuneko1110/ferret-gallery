import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addressKey, enforceRateLimit } from '$lib/server/rateLimit';

const TOO_MANY = expect.objectContaining({ status: 429 });
const MINUTE = 60_000;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const hit = (key: string) => enforceRateLimit('anonymousComment', key);

it('blocks after the limit and recovers when the window passes', () => {
  for (let i = 0; i < 3; i++) hit('recovers');
  expect(() => hit('recovers')).toThrow(TOO_MANY);

  vi.advanceTimersByTime(MINUTE + 1);
  expect(() => hit('recovers')).not.toThrow();
});

it('also applies the hourly limit', () => {
  for (let i = 0; i < 20; i++) {
    hit('hourly');
    vi.advanceTimersByTime(MINUTE / 2);
  }
  vi.advanceTimersByTime(2 * MINUTE);
  expect(() => hit('hourly')).toThrow(TOO_MANY);
});

it('counts visitors and actions separately', () => {
  for (let i = 0; i < 3; i++) hit('first');
  expect(() => hit('second')).not.toThrow();
  expect(() => enforceRateLimit('rating', 'first')).not.toThrow();
});

it.each([
  ['203.0.113.7', '203.0.113.7'],
  ['::ffff:203.0.113.7', '203.0.113.7'],
  ['2001:db8:1:2:aaaa::1', '2001:db8:1:2'],
  ['2001:0db8:0001:0002::9', '2001:db8:1:2'],
  ['2001:db8:1:3::1', '2001:db8:1:3'],
  ['fe80::1%eth0', 'fe80:0:0:0'],
  ['::1', '0:0:0:0'],
])('maps %s to %s', (address, key) => {
  expect(addressKey(address)).toBe(key);
});
