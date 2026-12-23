/*
  # Remove the public username to email lookup

  ## Problem
  `get_login_email_by_username(text)` is a SECURITY DEFINER function that was
  executable by the `anon` role. Anyone could call it over the REST API with a guessed
  or observed username (usernames are displayed on every comment) and receive that
  account's real email address, as well as learn which usernames exist from whether
  the result was null.

  The function existed only so the login form could map a username to the internal
  email address the auth system signs in with. Accounts created through the admin
  panel already use the deterministic `<username>@ferretgallery.local` convention;
  only older accounts carried a different address, which is why the lookup was needed.

  ## Changes

  1. Data normalisation
     - Every auth account whose sign-in address does not follow the
       `<username>@ferretgallery.local` convention is updated to follow it, in both
       `auth.users` and the matching `auth.identities` record, so that the login
       address can be derived from the submitted username with no lookup.
     - `profiles.email` is left untouched, so each user's real contact address is
       preserved. That column is readable only by the account owner and admins.

  2. Privileges revoked
     - EXECUTE on `get_login_email_by_username(text)` from `anon` and `authenticated`.
       The function is retained (owner-only) for reference but is no longer reachable
       from the REST API, which removes both the email disclosure and the
       account-enumeration difference.

  ## Notes

  1. Users continue to sign in with their username and existing password. Passwords
     are not touched.
  2. Email confirmation state is preserved.
*/

UPDATE auth.identities i
SET identity_data = jsonb_set(
      i.identity_data,
      '{email}',
      to_jsonb(p.username || '@ferretgallery.local')
    ),
    updated_at = now()
FROM public.profiles p
WHERE p.id = i.user_id
  AND i.provider = 'email'
  AND p.username IS NOT NULL
  AND lower(i.identity_data->>'email') <> p.username || '@ferretgallery.local';

UPDATE auth.users u
SET email = p.username || '@ferretgallery.local',
    updated_at = now()
FROM public.profiles p
WHERE p.id = u.id
  AND p.username IS NOT NULL
  AND lower(u.email) <> p.username || '@ferretgallery.local';

REVOKE EXECUTE ON FUNCTION public.get_login_email_by_username(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_login_email_by_username(text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.get_login_email_by_username(text) FROM PUBLIC;
