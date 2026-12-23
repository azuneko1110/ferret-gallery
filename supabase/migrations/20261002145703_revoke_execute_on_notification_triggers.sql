/*
  # Revoke direct RPC access on notification trigger functions

  ## Problem
  The three new SECURITY DEFINER trigger functions are callable by the `anon` and
  `authenticated` roles via the REST RPC endpoint. They are meant to run only as
  triggers, never as direct RPCs, so calling them directly is an unintended path.

  ## Changes

  1. EXECUTE revoked from PUBLIC, anon, and authenticated on:
     - `handle_comment_notification()`
     - `handle_rating_notification()`
     - `update_notifications_updated_at()`

  ## Notes

  1. Triggers call functions with the table owner's privileges, so revoking EXECUTE
     from roles does not affect trigger execution.
*/

REVOKE ALL ON FUNCTION public.handle_comment_notification() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_comment_notification() FROM anon;
REVOKE ALL ON FUNCTION public.handle_comment_notification() FROM authenticated;

REVOKE ALL ON FUNCTION public.handle_rating_notification() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_rating_notification() FROM anon;
REVOKE ALL ON FUNCTION public.handle_rating_notification() FROM authenticated;

REVOKE ALL ON FUNCTION public.update_notifications_updated_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_notifications_updated_at() FROM anon;
REVOKE ALL ON FUNCTION public.update_notifications_updated_at() FROM authenticated;
