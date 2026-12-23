/*
  # Remove unused profile create and delete privileges

  ## Problem
  The `authenticated` role held INSERT (all columns, including `role`) and DELETE on
  `profiles`. No row level security policy permits either, so they are inert today,
  but `profiles.role` is the column that decides who is an administrator, so no
  standing write authority on this table should remain.

  ## Changes

  1. Privileges revoked
     - INSERT, DELETE on `profiles` from `authenticated`.

  ## Notes

  1. Profile rows are created by the `on_auth_user_created` trigger, which runs as its
     owner, so sign-up is unaffected.
  2. Role changes continue to go through `admin_set_user_role`, which checks that the
     caller is an admin.
*/

REVOKE INSERT, DELETE ON public.profiles FROM authenticated;
