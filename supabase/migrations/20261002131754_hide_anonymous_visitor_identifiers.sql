/*
  # Keep anonymous visitor identifiers out of public reads

  ## Problem
  `ratings` is publicly readable (`public_read_ratings USING (true)`) so the star
  averages can be displayed, and the SELECT grant covered every column — including
  `anonymous_visitor_id`. That column is the only credential an anonymous rater has,
  so publishing it let anybody harvest identifiers and then read or alter other
  visitors' ratings by replaying them.

  ## Changes

  1. Column-level read access
     - Table-level SELECT on `ratings` is revoked from `anon` and `authenticated` and
       re-granted only on `(id, illustration_id, user_id, rating, created_at, updated_at)`.
       Everything the gallery and artwork pages read is still readable;
       `anonymous_visitor_id` is no longer selectable or filterable by the client.

  2. New function
     - `get_anonymous_rating(p_illustration_id uuid, p_visitor_id uuid)` SECURITY
       DEFINER with a pinned search_path. Returns the rating belonging to the supplied
       visitor identifier, so a returning visitor is still shown their own rating
       without the identifier column being exposed.

  ## Notes

  1. The public average and rating count are unaffected.
  2. Row level security on `ratings` is unchanged.
*/

REVOKE SELECT ON public.ratings FROM anon;
REVOKE SELECT ON public.ratings FROM authenticated;

GRANT SELECT (id, illustration_id, user_id, rating, created_at, updated_at)
  ON public.ratings TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_anonymous_rating(
  p_illustration_id uuid,
  p_visitor_id uuid
)
RETURNS smallint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT rating
  FROM public.ratings
  WHERE illustration_id = p_illustration_id
    AND anonymous_visitor_id = p_visitor_id
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_anonymous_rating(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_anonymous_rating(uuid, uuid) TO anon, authenticated;
