import type { SupabaseClient } from '@supabase/supabase-js';

const PAGE_SIZE = 1000;

export type RatingAggregates = Record<string, { average: number; count: number }>;

/** Average and count per rated illustration. Reads in pages: the API caps rows. */
export async function loadRatingAggregates(
  supabase: SupabaseClient,
  signal: AbortSignal
): Promise<RatingAggregates> {
  const totals: Record<string, { sum: number; count: number }> = {};

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('ratings')
      .select('illustration_id, rating')
      .order('id')
      .range(from, from + PAGE_SIZE - 1)
      .abortSignal(signal);

    if (error) {
      // Non-critical: the gallery works without ratings.
      console.error('ratings load failed:', error);
      return {};
    }
    for (const row of data) {
      const total = (totals[row.illustration_id] ??= { sum: 0, count: 0 });
      total.sum += row.rating;
      total.count += 1;
    }
    if (data.length < PAGE_SIZE) break;
  }

  return Object.fromEntries(
    Object.entries(totals).map(([id, { sum, count }]) => [
      id,
      { average: Math.round((sum / count) * 10) / 10, count },
    ])
  );
}
