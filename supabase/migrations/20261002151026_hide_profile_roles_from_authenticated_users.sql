/*
  # Stop exposing account roles and signup dates to ordinary signed-in users

  1. Why
     The `anon_select_profile_username` policy is intentionally `USING (true)` so
     that comment author names can be displayed, but it applies to the
     `authenticated` role as well, and that role held column SELECT on `role` and
     `created_at`. Any ordinary signed-in user could therefore list every account
     and see which one is the administrator — the account worth attacking, since
     usernames are also the login identifier.

  2. Changes
     - New function `admin_list_profiles()`: SECURITY DEFINER, pinned search_path,
       raises `not authorized` unless `is_admin()` is true for the caller, and
       returns `id, username, role, created_at` for all accounts. EXECUTE is
       granted to `authenticated` only (revoked from PUBLIC and `anon`).
     - SELECT on `public.profiles.role` and `public.profiles.created_at` is revoked
       from `authenticated`. `id` and `username` remain readable, which is what
       comment author display needs.

  3. Security
     - Administrators keep the full account list, now through a function that
       authorizes the caller itself instead of relying on a column grant held by
       every signed-in user.
     - No policy is changed, and `anon` access (already limited to `id, username`)
       is untouched.
*/

CREATE OR REPLACE FUNCTION public.admin_list_profiles()
RETURNS TABLE (id uuid, username text, role text, created_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  RETURN QUERY
    SELECT p.id, p.username, p.role, p.created_at
    FROM public.profiles p
    ORDER BY p.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_profiles() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_list_profiles() FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_list_profiles() TO authenticated;

REVOKE SELECT (role, created_at) ON public.profiles FROM authenticated;
