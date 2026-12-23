/*
  # Revoke unused anonymous write privileges

  The `anon` role holds PostgreSQL's default INSERT/UPDATE/DELETE privileges on
  the public tables. No policy permits those commands for `anon`, so no write is
  possible today, but the privilege is already in place and would be activated by
  any future permissive policy. The application never writes to these tables as
  an anonymous caller: every write path attaches a bearer token.

  SELECT is deliberately left untouched so the unauthenticated gallery keeps
  working through `anon_select_illustrations`.
*/

REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.illustrations FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.favorites FROM anon;
