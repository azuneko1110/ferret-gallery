/*
# Add get_user_role function for server-side role lookup

The server hooks need to look up a user's role from the profiles table,
but RLS policies on profiles can interfere with this lookup when using
the user's own token. This function runs with SECURITY DEFINER
privileges, bypassing RLS, and returns the user's role safely.

## Changes
1. New function `get_user_role(uuid)` returns the user's role text
2. Function is SECURITY DEFINER, owned by postgres, and only executable
   by authenticated users
3. The function takes a user_id parameter and returns the role from
   the profiles table
*/

DROP FUNCTION IF EXISTS public.get_user_role(uuid);
CREATE FUNCTION public.get_user_role(target_user_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM profiles WHERE id = target_user_id;
$$;

REVOKE ALL ON FUNCTION public.get_user_role(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_user_role(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_user_role(uuid) TO authenticated;