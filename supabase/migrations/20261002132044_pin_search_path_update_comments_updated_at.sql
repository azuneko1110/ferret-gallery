/*
  # Pin the lookup path on the comment timestamp trigger function

  ## Problem
  `update_comments_updated_at()` had no fixed `search_path`, so object resolution
  inside it depended on the caller's path.

  ## Changes

  1. Functions modified
     - `update_comments_updated_at()` now runs with `search_path = public, pg_temp`.

  ## Notes

  1. Behaviour is unchanged: the trigger still stamps `updated_at` with `now()`.
*/

ALTER FUNCTION public.update_comments_updated_at() SET search_path = public, pg_temp;
