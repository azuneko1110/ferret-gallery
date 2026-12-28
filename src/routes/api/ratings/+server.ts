import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createServerClient } from '$lib/supabase/server';
import {
  addressKey,
  DB_RATE_LIMITED,
  enforceRateLimit,
  tooManyRequests,
} from '$lib/server/rateLimit';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RatingAggregate {
  illustration_id: string;
  average: number;
  count: number;
}

interface RatingResponse {
  aggregates: Record<string, RatingAggregate>;
  userRating: number | null;
}

/**
 * GET /api/ratings?ids=<uuid>,<uuid>,...&visitorId=<uuid>
 * Returns aggregate ratings (average + count) for each illustration,
 * plus the current visitor's existing rating if one exists.
 */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
  const idsParam = url.searchParams.get('ids');
  const visitorId = url.searchParams.get('visitorId');

  if (!idsParam) {
    return json({ aggregates: {}, userRating: null });
  }

  const ids = idsParam
    .split(',')
    .map((s) => s.trim())
    .filter((s) => UUID_RE.test(s));

  if (ids.length === 0) {
    return json({ aggregates: {}, userRating: null });
  }

  const supabase = createServerClient(cookies);

  // Fetch all ratings for the requested illustrations
  const { data: ratingRows, error: fetchErr } = await supabase
    .from('ratings')
    .select('illustration_id, rating')
    .in('illustration_id', ids);

  if (fetchErr) {
    console.error('ratings fetch failed:', fetchErr);
    return json({ aggregates: {}, userRating: null });
  }

  // Compute aggregates in-memory (group by illustration_id)
  const aggregates: Record<string, RatingAggregate> = {};
  for (const id of ids) {
    aggregates[id] = { illustration_id: id, average: 0, count: 0 };
  }

  for (const row of ratingRows ?? []) {
    const agg = aggregates[row.illustration_id];
    if (!agg) continue;
    if (agg.count === 0) {
      agg.average = row.rating;
    } else {
      agg.average = (agg.average * agg.count + row.rating) / (agg.count + 1);
    }
    agg.count += 1;
  }

  // Round averages to 1 decimal place
  for (const id of ids) {
    if (aggregates[id].count > 0) {
      aggregates[id].average = Math.round(aggregates[id].average * 10) / 10;
    }
  }

  // Determine the current visitor's rating.
  // For a single-illustration request, we return the visitor's rating directly.
  // For multi-illustration requests, we only return userRating if a single id was queried.
  let userRating: number | null = null;

  if (ids.length === 1) {
    const illustrationId = ids[0];

    if (locals.user) {
      // Rating authorship is not readable through the data API, so the caller's
      // own rating is looked up by a server-side function keyed on their session.
      const { data: ownRating } = await supabase.rpc('get_user_rating', {
        p_illustration_id: illustrationId,
      });
      userRating = (ownRating as number | null) ?? null;
    } else if (visitorId && UUID_RE.test(visitorId)) {
      // The anonymous visitor identifier is not readable through the data API,
      // so this lookup goes through a server-side function instead.
      const { data: anonRating } = await supabase.rpc('get_anonymous_rating', {
        p_illustration_id: illustrationId,
        p_visitor_id: visitorId,
      });
      userRating = (anonRating as number | null) ?? null;
    }
  }

  const response: RatingResponse = { aggregates, userRating };
  return json(response);
};

/**
 * POST /api/ratings
 * Body: { illustrationId, rating, visitorId? }
 *
 * For authenticated users, uses the server-side user ID (never trusts
 * a client-supplied user_id). For anonymous visitors, uses the provided
 * visitorId. Uses upsert logic to enforce one rating per entity per artwork.
 */
export const POST: RequestHandler = async ({ request, locals, cookies, getClientAddress }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw error(400, 'Invalid request.');
  }

  const illustrationId = (body as { illustrationId?: unknown })?.illustrationId;
  const rawRating = (body as { rating?: unknown })?.rating;
  const visitorId = (body as { visitorId?: unknown })?.visitorId;

  if (typeof illustrationId !== 'string' || !UUID_RE.test(illustrationId)) {
    throw error(400, 'Invalid illustration id.');
  }

  // Validate rating is an integer between 1 and 5
  if (typeof rawRating !== 'number' || !Number.isInteger(rawRating) || rawRating < 1 || rawRating > 5) {
    throw error(400, 'Rating must be an integer between 1 and 5.');
  }

  enforceRateLimit('rating', locals.user?.id ?? addressKey(getClientAddress()));

  const supabase = createServerClient(cookies);

  let ratingValue: number;

  if (locals.user) {
    // The rating is saved by a server-side function that derives the owner from
    // the session and claims the row atomically, so no client-supplied user id is
    // involved and two concurrent saves cannot create duplicate rows.
    const { data: saved, error: saveErr } = await supabase.rpc(
      'rate_illustration_as_user',
      {
        p_illustration_id: illustrationId,
        p_rating: rawRating,
      },
    );

    if (saveErr || saved === null || saved === undefined) {
      console.error('rating save failed:', saveErr);
      throw error(400, 'Could not save your rating.');
    }

    ratingValue = saved as number;
  } else {
    if (typeof visitorId !== 'string' || !UUID_RE.test(visitorId)) {
      throw error(400, 'Valid visitor identifier required for anonymous ratings.');
    }

    // Anonymous visitors have no write access to the ratings table. All anonymous
    // writes go through this function, which can only ever touch the single row
    // belonging to the supplied visitor identifier and does so atomically.
    const { data: saved, error: rpcErr } = await supabase.rpc(
      'rate_illustration_anonymously',
      {
        p_illustration_id: illustrationId,
        p_visitor_id: visitorId,
        p_rating: rawRating,
      },
    );

    if (rpcErr?.code === DB_RATE_LIMITED) tooManyRequests();
    if (rpcErr || saved === null || saved === undefined) {
      console.error('anonymous rating save failed:', rpcErr);
      throw error(400, 'Could not save your rating.');
    }

    ratingValue = saved as number;
  }

  // Fetch updated aggregate for this illustration
  const { data: allRatings } = await supabase
    .from('ratings')
    .select('rating')
    .eq('illustration_id', illustrationId);

  const allValues = (allRatings ?? []).map((r: { rating: number }) => r.rating);
  const newCount = allValues.length;
  const newAverage =
    newCount > 0
      ? Math.round((allValues.reduce((a: number, b: number) => a + b, 0) / newCount) * 10) / 10
      : 0;

  return json({
    rating: ratingValue,
    aggregate: {
      illustration_id: illustrationId,
      average: newAverage,
      count: newCount,
    },
  });
};
