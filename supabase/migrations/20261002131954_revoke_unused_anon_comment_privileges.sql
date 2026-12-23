/*
  # Remove unused anonymous write privileges on comments

  ## Problem
  The `anon` role held UPDATE and DELETE privileges on `comments` covering every
  column. No row level security policy permits anonymous updates or deletes, so the
  privilege is inert today, but it is standing authority that would turn into mass
  comment tampering the moment any permissive anonymous write policy were added.

  ## Changes

  1. Privileges revoked
     - UPDATE, DELETE on `comments` from `anon`.

  ## Notes

  1. Anonymous visitors can still post comments (`anon_insert_comments`) and read them.
  2. Signed-in users keep editing and deleting their own comments, and admins keep
     deleting any comment.
*/

REVOKE UPDATE, DELETE ON public.comments FROM anon;
