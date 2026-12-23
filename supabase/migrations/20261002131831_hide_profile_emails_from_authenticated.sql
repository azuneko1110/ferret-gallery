/*
  # Stop signed-in users from reading every account's email address

  ## Problem
  The `anon_select_profile_username` policy on `profiles` is `USING (true)` for both
  `anon` and `authenticated`. The `anon` role had already been narrowed to the
  `(id, username)` columns, but `authenticated` still held SELECT on every column,
  so any ordinary signed-in account could request `select=username,email,role` and
  receive every registered user's real email address.

  ## Changes

  1. Privileges revoked
     - SELECT on the `email` column of `profiles` from `authenticated`.

  ## Notes

  1. No application code reads `profiles.email` through a user session: the session
     helper reads `username`, the comment views read `id, username, role`, and the
     admin view reads `id, username, role, created_at`. Those all keep working.
  2. The administrator's own account email remains available from the session itself.
*/

REVOKE SELECT (email) ON public.profiles FROM authenticated;
