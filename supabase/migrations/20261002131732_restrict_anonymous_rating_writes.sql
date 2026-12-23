/*
  # Restrict anonymous rating writes to a single server-enforced path

  ## Problem
  The `anon` role held a blanket INSERT/UPDATE/DELETE grant on `ratings`, and the
  `anon_update_ratings` policy used `USING (user_id IS NULL)` with no `WITH CHECK`
  and no scoping to the caller. Any unauthenticated caller using the public anon key
  could therefore rewrite, retarget or delete every anonymous rating in the table by
  calling the Data API directly, bypassing the application entirely.

  ## Changes

  1. Policies removed
     - `anon_insert_ratings` (INSERT, anon)
     - `anon_update_ratings` (UPDATE, anon)

  2. Privileges revoked
     - INSERT, UPDATE, DELETE on `ratings` from `anon`
     - DELETE on `ratings` from `authenticated` (no DELETE policy ever existed)

  3. New function
     - `rate_illustration_anonymously(p_illustration_id uuid, p_visitor_id uuid, p_rating integer)`
       SECURITY DEFINER with a pinned search_path. Validates that the rating is an
       integer between 1 and 5, then performs a single atomic
       `INSERT ... ON CONFLICT DO UPDATE` scoped to the supplied visitor identifier.
       This is now the only way an anonymous visitor can write a rating, and it can
       only ever touch the one row belonging to the identifier passed in. Being
       atomic, it also removes the read-then-write race in the old API code.

  ## Notes

  1. Authenticated ratings are unchanged: `insert_own_ratings` and
     `update_own_ratings` remain, both scoped with `auth.uid() = user_id`.
  2. Public read access to ratings is unchanged by this migration.
*/

DROP POLICY IF EXISTS "anon_insert_ratings" ON public.ratings;
DROP POLICY IF EXISTS "anon_update_ratings" ON public.ratings;

REVOKE INSERT, UPDATE, DELETE ON public.ratings FROM anon;
REVOKE DELETE ON public.ratings FROM authenticated;

CREATE OR REPLACE FUNCTION public.rate_illustration_anonymously(
  p_illustration_id uuid,
  p_visitor_id uuid,
  p_rating integer
)
RETURNS smallint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_rating smallint;
BEGIN
  IF p_illustration_id IS NULL OR p_visitor_id IS NULL THEN
    RAISE EXCEPTION 'invalid rating request';
  END IF;

  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'rating must be an integer between 1 and 5';
  END IF;

  INSERT INTO public.ratings (illustration_id, anonymous_visitor_id, rating)
  VALUES (p_illustration_id, p_visitor_id, p_rating::smallint)
  ON CONFLICT (illustration_id, anonymous_visitor_id)
    WHERE anonymous_visitor_id IS NOT NULL
  DO UPDATE SET rating = EXCLUDED.rating
  RETURNING rating INTO v_rating;

  RETURN v_rating;
END;
$$;

REVOKE ALL ON FUNCTION public.rate_illustration_anonymously(uuid, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rate_illustration_anonymously(uuid, uuid, integer) TO anon, authenticated;
