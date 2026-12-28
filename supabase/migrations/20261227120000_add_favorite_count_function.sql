/*
  # Public favourite totals

  RLS only lets users read their own favourites, so counting rows through the
  data API returned 0 or 1 for everyone. This function returns the total for one
  illustration without exposing who favourited it.
*/

CREATE OR REPLACE FUNCTION public.get_favorite_count(p_illustration_id uuid)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT count(*) FROM public.favorites WHERE illustration_id = p_illustration_id;
$$;

REVOKE ALL ON FUNCTION public.get_favorite_count(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_favorite_count(uuid) TO anon, authenticated;
