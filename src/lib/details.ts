import type { ArtworkDetails } from '$lib/types/artwork';

/** Bound a lightbox request even if navigation preload never settles. */
export async function readDetails(
  load: () => Promise<{ type: string; status?: number; data?: unknown }>
): Promise<ArtworkDetails | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      load(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 12000);
      }),
    ]);
    if (result?.type !== 'loaded' || result.status !== 200 || !result.data) return null;
    const { favoriteCount, comments, ratingAverage, ratingCount, userRating } =
      result.data as ArtworkDetails;
    if (!Array.isArray(comments)) return null;
    return { favoriteCount, comments, ratingAverage, ratingCount, userRating };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
