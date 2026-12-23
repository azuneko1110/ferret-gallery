/*
  # Pin the lookup path on the rating timestamp trigger function

  ## Problem
  `update_ratings_updated_at()` had no fixed `search_path`, so object resolution
  inside it depended on the caller's path. Pinning the path is the standard hardening
  for trigger functions.

  ## Changes

  1. Functions modified
     - `update_ratings_updated_at()` now runs with `search_path = public, pg_temp`.

  ## Notes

  1. Behaviour is unchanged: the trigger still stamps `updated_at` with `now()`.
*/

ALTER FUNCTION public.update_ratings_updated_at() SET search_path = public, pg_temp;
