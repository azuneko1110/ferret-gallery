import type { SupabaseClient } from '@supabase/supabase-js';

const PAGE_SIZE = 1000;
export type RatingAggregates = Record<string, { average: number; count: number }>;

/** Page over summaries, never individual votes. Null indicates a failed read. */
export async function loadRatingAggregates(
  supabase: SupabaseClient,
  signal: AbortSignal,
  ids?: string[]
): Promise<RatingAggregates | null> {
  const totals: RatingAggregates = {};
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .rpc('rating_summary', { p_ids: ids ?? null })
      .order('illustration_id')
      .range(from, from + PAGE_SIZE - 1)
      .abortSignal(signal);

    if (error) {
      console.error('ratings load failed:', error);
      return null;
    }
    for (const { illustration_id, average, count } of data) {
      totals[illustration_id] = { average, count };
    }
    if (data.length < PAGE_SIZE) return totals;
  }
}
