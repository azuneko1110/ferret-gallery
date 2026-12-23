-- Fix infinite RLS recursion on profiles.
--
-- The admin-check policies on profiles, illustrations, and storage.objects
-- all inline `EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')`.
-- When RLS is enabled on profiles, that inner SELECT triggers profiles' own
-- policies, which themselves query profiles → infinite recursion.
--
-- Solution: a SECURITY DEFINER function `is_admin()` that reads profiles
-- as the table owner (bypassing RLS), then replace every inline admin
-- check with a call to this function.

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin FROM anon;
GRANT EXECUTE ON FUNCTION public.is_admin TO authenticated;

-- Replace profiles admin policies
DROP POLICY IF EXISTS "admin_select_all_profiles" ON profiles;
CREATE POLICY "admin_select_all_profiles"
  ON profiles FOR SELECT
  TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_update_all_profiles" ON profiles;
CREATE POLICY "admin_update_all_profiles"
  ON profiles FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Replace illustrations admin policies
DROP POLICY IF EXISTS "admin_insert_illustrations" ON illustrations;
CREATE POLICY "admin_insert_illustrations"
  ON illustrations FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_update_illustrations" ON illustrations;
CREATE POLICY "admin_update_illustrations"
  ON illustrations FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "admin_delete_illustrations" ON illustrations;
CREATE POLICY "admin_delete_illustrations"
  ON illustrations FOR DELETE
  TO authenticated USING (public.is_admin());

-- Replace storage.objects admin policies
DROP POLICY IF EXISTS "admin_upload_illustrations" ON storage.objects;
CREATE POLICY "admin_upload_illustrations"
  ON storage.objects FOR INSERT
  TO authenticated WITH CHECK (
    bucket_id = 'illustrations' AND public.is_admin()
  );

DROP POLICY IF EXISTS "admin_delete_illustrations_storage" ON storage.objects;
CREATE POLICY "admin_delete_illustrations_storage"
  ON storage.objects FOR DELETE
  TO authenticated USING (
    bucket_id = 'illustrations' AND public.is_admin()
  );
