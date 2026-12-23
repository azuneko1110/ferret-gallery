/*
  # Remove all client-reachable UPDATE access to public.profiles

  The only column signed-in users could still write was `email`, which no
  application feature ever updates: it is populated by the `handle_new_user`
  trigger from `auth.users.email`. Leaving the grant in place let any member
  rewrite the address their account is listed under on the admin screen.

  Role changes already go through `public.admin_set_user_role`, a
  SECURITY DEFINER function that checks `public.is_admin()`, so no feature
  depends on a direct UPDATE from the anon or authenticated role.
*/

REVOKE UPDATE ON public.profiles FROM authenticated;
REVOKE UPDATE ON public.profiles FROM anon;
