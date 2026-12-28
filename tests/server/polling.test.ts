import { afterEach, expect, it, vi } from 'vitest';
import { pollWhileVisible } from '$lib/notificationPolling';
afterEach(() => vi.useRealTimers());
it.each([true, false])(
  'pauses hidden tabs and refreshes on return (initially hidden %s)',
  async (hidden) => {
    vi.useFakeTimers();
    const doc = Object.assign(new EventTarget(), { hidden });
    vi.stubGlobal('document', doc);
    const fetch = vi.fn(async () => {});
    const stop = pollWhileVisible(fetch);
    await vi.advanceTimersByTimeAsync(30000);
    expect(fetch).toHaveBeenCalledTimes(hidden ? 0 : 1);
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    fetch.mockClear();
    await vi.advanceTimersByTimeAsync(90000);
    expect(fetch).not.toHaveBeenCalled();
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(fetch).toHaveBeenCalledTimes(1);
    stop();
    doc.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(60000);
    expect(fetch).toHaveBeenCalledTimes(1);
  }
);
it('cancels an in-flight request without starting overlapping polls', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  const fetch = vi.fn<(signal: AbortSignal) => Promise<void>>(() => new Promise<void>(() => {}));
  const stop = pollWhileVisible(fetch);
  await vi.advanceTimersByTimeAsync(90000);
  expect(fetch).toHaveBeenCalledTimes(1);
  stop();
  expect(fetch.mock.calls[0][0].aborted).toBe(true);
});
