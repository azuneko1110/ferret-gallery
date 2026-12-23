-- Revoke EXECUTE on handle_new_user from all roles that shouldn't call it directly.
-- This function is a SECURITY DEFINER trigger that auto-creates a profile row;
-- it should only be invoked by the database trigger, never via the REST API.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;