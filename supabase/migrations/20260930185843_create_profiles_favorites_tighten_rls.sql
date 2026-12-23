CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_profile" ON profiles;
CREATE POLICY "select_own_profile"
  ON profiles FOR SELECT
  TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "update_own_profile" ON profiles;
CREATE POLICY "update_own_profile"
  ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Admin can read all profiles (for the admin panel)
DROP POLICY IF EXISTS "admin_select_all_profiles" ON profiles;
CREATE POLICY "admin_select_all_profiles"
  ON profiles FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- Admin can update profiles including role (for the admin panel)
DROP POLICY IF EXISTS "admin_update_all_profiles" ON profiles;
CREATE POLICY "admin_update_all_profiles"
  ON profiles FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- favorites table
CREATE TABLE IF NOT EXISTS favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  illustration_id uuid NOT NULL REFERENCES illustrations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, illustration_id)
);

CREATE INDEX IF NOT EXISTS favorites_user_id_idx ON favorites (user_id);
CREATE INDEX IF NOT EXISTS favorites_illustration_id_idx ON favorites (illustration_id);

ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_favorites" ON favorites;
CREATE POLICY "select_own_favorites"
  ON favorites FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_favorites" ON favorites;
CREATE POLICY "insert_own_favorites"
  ON favorites FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_favorites" ON favorites;
CREATE POLICY "delete_own_favorites"
  ON favorites FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role)
  VALUES (new.id, new.email, 'user');
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Tighten illustrations RLS: authenticated-only SELECT, admin-only writes
DROP POLICY IF EXISTS "anon_select_illustrations" ON illustrations;
CREATE POLICY "authenticated_select_illustrations"
  ON illustrations FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_illustrations" ON illustrations;
DROP POLICY IF EXISTS "anon_insert_illustrations" ON illustrations;
CREATE POLICY "admin_insert_illustrations"
  ON illustrations FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "anon_update_illustrations" ON illustrations;
DROP POLICY IF EXISTS "anon_update_illustrations" ON illustrations;
CREATE POLICY "admin_update_illustrations"
  ON illustrations FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "anon_delete_illustrations" ON illustrations;
DROP POLICY IF EXISTS "anon_delete_illustrations" ON illustrations;
CREATE POLICY "admin_delete_illustrations"
  ON illustrations FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- Tighten storage policies: authenticated-only read, admin-only upload/delete
DROP POLICY IF EXISTS "anon_read_illustrations" ON storage.objects;
CREATE POLICY "authenticated_read_illustrations"
  ON storage.objects FOR SELECT
  TO authenticated USING (bucket_id = 'illustrations');

DROP POLICY IF EXISTS "anon_upload_illustrations" ON storage.objects;
DROP POLICY IF EXISTS "anon_upload_illustrations" ON storage.objects;
CREATE POLICY "admin_upload_illustrations"
  ON storage.objects FOR INSERT
  TO authenticated WITH CHECK (
    bucket_id = 'illustrations'
    AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "anon_delete_illustrations_storage" ON storage.objects;
DROP POLICY IF EXISTS "anon_delete_illustrations_storage" ON storage.objects;
CREATE POLICY "admin_delete_illustrations_storage"
  ON storage.objects FOR DELETE
  TO authenticated USING (
    bucket_id = 'illustrations'
    AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );