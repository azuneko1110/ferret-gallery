/*
  # Prevent self-promotion to admin

  1. Column privileges
     - Revoke blanket UPDATE on public.profiles from anon and authenticated.
       The row-level policy update_own_profile authorised the row but the
       table grant covered every column, letting any member set their own
       role to 'admin'.
     - Re-grant UPDATE only on the email column to authenticated so a member
       can still correct their own contact address.

  2. Privileged mutation
     - Add admin_set_user_role(), a SECURITY DEFINER function that performs
       role changes only after confirming the caller is an admin and that the
       requested value is one of the two allowed roles.

  3. Notes
     - SELECT is untouched, so every existing read keeps working.
*/

REVOKE UPDATE ON public.profiles FROM anon;
REVOKE UPDATE ON public.profiles FROM authenticated;

GRANT UPDATE (email) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(
  target_user_id uuid,
  new_role text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  IF new_role IS NULL OR new_role NOT IN ('user', 'admin') THEN
    RAISE EXCEPTION 'invalid role';
  END IF;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid user';
  END IF;

  UPDATE public.profiles
  SET role = new_role
  WHERE id = target_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_role(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_user_role(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) TO authenticated;
