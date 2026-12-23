/*
# Restrict get_user_role to only return the caller's own role

The function previously took an arbitrary target_user_id parameter,
which meant any authenticated user could look up any other user's role.
This change makes the function use auth.uid() instead of a parameter,
so it only returns the calling user's own role.

## Changes
1. Drop and recreate get_user_role() with no parameters
2. Function uses auth.uid() to look up the caller's own role
3. Still SECURITY DEFINER to bypass RLS on profiles
4. Still only executable by authenticated
*/

DROP FUNCTION IF EXISTS public.get_user_role(uuid);
DROP FUNCTION IF EXISTS public.get_user_role();

CREATE FUNCTION public.get_user_role()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM profiles WHERE id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.get_user_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_user_role() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_user_role() TO authenticated;