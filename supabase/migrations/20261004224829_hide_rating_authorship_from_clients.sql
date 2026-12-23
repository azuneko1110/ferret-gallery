/*
  # Hide rating authorship from the Data API

  1. New functions
     - `get_user_rating(p_illustration_id uuid)` returns the calling account's own
       rating for one artwork, keyed on auth.uid().
     - `rate_illustration_as_user(p_illustration_id uuid, p_rating integer)` saves the
       calling account's rating atomically, keyed on auth.uid().
  2. Security
     - Both are SECURITY DEFINER with a pinned search_path and EXECUTE granted only
       to `authenticated`.
     - SELECT on ratings.user_id is revoked from `anon` and `authenticated`, so the
       column can no longer be read or filtered on through the Data API. Aggregate
       reads (illustration_id, rating) are unaffected.
*/

CREATE OR REPLACE FUNCTION public.get_user_rating(p_illustration_id uuid)
RETURNS smallint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT r.rating
  FROM public.ratings r
  WHERE r.illustration_id = p_illustration_id
    AND r.user_id = auth.uid()
    AND auth.uid() IS NOT NULL
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.rate_illustration_as_user(
  p_illustration_id uuid,
  p_rating integer
)
RETURNS smallint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_rating smallint;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  IF p_illustration_id IS NULL THEN
    RAISE EXCEPTION 'invalid rating request';
  END IF;

  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'rating must be an integer between 1 and 5';
  END IF;

  INSERT INTO public.ratings (illustration_id, user_id, rating)
  VALUES (p_illustration_id, v_user, p_rating::smallint)
  ON CONFLICT (illustration_id, user_id) WHERE user_id IS NOT NULL
  DO UPDATE SET rating = EXCLUDED.rating
  RETURNING rating INTO v_rating;

  RETURN v_rating;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_user_rating(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rate_illustration_as_user(uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_user_rating(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.rate_illustration_as_user(uuid, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_user_rating(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rate_illustration_as_user(uuid, integer) TO authenticated;

REVOKE SELECT (user_id) ON public.ratings FROM anon;
REVOKE SELECT (user_id) ON public.ratings FROM authenticated;
