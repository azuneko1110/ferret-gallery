/*
# Revoke EXECUTE on handle_new_user from anon and authenticated

The handle_new_user() function is a SECURITY DEFINER trigger function that
auto-creates a profile row when a new auth user is created. It should only
be invoked by the database trigger, not by any client via the REST API.
*/

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;