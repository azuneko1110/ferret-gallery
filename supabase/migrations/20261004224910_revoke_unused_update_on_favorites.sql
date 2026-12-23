/*
  # Remove the unused UPDATE privilege on favorites

  No application code updates a favourite row (saving and removing use INSERT and
  DELETE), and the table has no UPDATE policy, so this privilege can only ever
  become a hazard if a permissive policy is added later.
*/

REVOKE UPDATE ON public.favorites FROM authenticated;
REVOKE UPDATE ON public.favorites FROM anon;
