/*
  # Corrective: actually withhold the email column on profiles

  ## Problem
  The previous migration issued `REVOKE SELECT (email) ON profiles FROM authenticated`,
  but a column-level revoke cannot remove a table-level SELECT grant, so signed-in
  users still held read access to every column including `email`.

  ## Changes

  1. Privileges replaced
     - Table-level SELECT on `profiles` is revoked from `authenticated` and re-granted
       as a column-level grant on `(id, username, role, created_at)` only.

  ## Notes

  1. Everything the app reads keeps working: the session helper reads `username`, the
     comment views read `id, username, role`, the admin view reads
     `id, username, role, created_at`.
  2. `email` is no longer selectable or filterable by any client role.
*/

REVOKE SELECT ON public.profiles FROM authenticated;

GRANT SELECT (id, username, role, created_at) ON public.profiles TO authenticated;
