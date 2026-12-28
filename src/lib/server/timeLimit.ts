/** How long a page waits for Supabase before it renders without the result. */
const MAX_WAIT_MS = 4_000;

/**
 * Resolves to null when `work` takes too long. The work itself carries on unless
 * `onTimeout` stops it.
 */
export async function withinLimit<T>(
  work: PromiseLike<T>,
  onTimeout?: () => void
): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      resolve(null);
      onTimeout?.();
    }, MAX_WAIT_MS);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** Give related reads one deadline and abort their network requests together. */
export function limitedRead<T>(read: (signal: AbortSignal) => PromiseLike<T>) {
  const controller = new AbortController();
  return withinLimit(read(controller.signal), () => controller.abort());
}
