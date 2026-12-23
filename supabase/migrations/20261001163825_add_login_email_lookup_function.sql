/*
# Add get_login_email_by_username function

## Summary
Allows the login flow to resolve a username to its internal Supabase Auth
email without needing the service role key. The profiles table is
RLS-protected (only own profile or admin can read), so an unauthenticated
visitor cannot query it directly. This SECURITY DEFINER function provides
a safe, narrow lookup that returns only the internal fake email needed
for signInWithPassword.

## Security
- SECURITY DEFINER so it bypasses RLS for this specific read-only lookup.
- Returns only the `email` column (which is a fake internal email like
  `username@ferretgallery.local`), not any sensitive data.
- Executable by anon and authenticated roles (login happens before auth).
- search_path is locked to public for safety.

## Notes
1. The returned email is a deterministic fake address derived from the
   username, so exposing it does not leak any real user information.
2. If the username does not exist, the function returns NULL, and the
   login flow falls back to a decoy email so timing does not reveal
   whether the account exists.
*/

CREATE OR REPLACE FUNCTION public.get_login_email_by_username(p_username text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
BEGIN
  SELECT email INTO v_email
  FROM public.profiles
  WHERE username = lower(p_username)
  LIMIT 1;

  RETURN v_email;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_login_email_by_username(text) TO anon, authenticated;
