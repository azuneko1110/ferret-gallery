/*
# Create illustrations table and storage bucket (no auth, public access)

## Purpose
Stores metadata for illustrations uploaded by users. Image files are stored
in the Supabase storage bucket "illustrations" and the table holds the
metadata (title, description, tags) plus the storage path.

## 1. New Tables
- `illustrations`
  - `id` (uuid, primary key, auto-generated)
  - `title` (text, not null) — user-provided title
  - `description` (text, not null) — user-provided description
  - `tags` (text[], not null, default empty array) — list of tag strings for filtering
  - `storage_path` (text, not null) — path to the image file in the storage bucket
  - `image_url` (text) — full public URL of the image for convenient frontend use
  - `created_at` (timestamptz, default now()) — when the image was uploaded

## 2. Indexes
- `illustrations_created_at_idx` on `created_at DESC` for newest-first ordering
- `illustrations_tags_idx` GIN index on `tags` for efficient tag filtering

## 3. Storage
- Create public bucket `illustrations` for image file uploads
- Anyone can upload, read, and delete files (no auth required for now)

## 4. Security (RLS)
- Enable RLS on `illustrations` table
- All CRUD operations allowed for `anon, authenticated` since the app has no
  sign-in screen yet. This is intentional public/shared data.
- When authentication is added later, these policies should be tightened.

## 5. Important Notes
1. This is a single-tenant setup — no user_id column, no auth.uid() checks.
2. The storage bucket is public so images can be displayed without signed URLs.
3. Policies use `USING (true)` / `WITH CHECK (true)` because data is intentionally
   public. This will be replaced with ownership checks when auth is added.
*/

CREATE TABLE IF NOT EXISTS illustrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  storage_path text NOT NULL,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS illustrations_created_at_idx
  ON illustrations (created_at DESC);

CREATE INDEX IF NOT EXISTS illustrations_tags_idx
  ON illustrations USING GIN (tags);

ALTER TABLE illustrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_illustrations" ON illustrations;
CREATE POLICY "anon_select_illustrations"
  ON illustrations FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_illustrations" ON illustrations;
CREATE POLICY "anon_insert_illustrations"
  ON illustrations FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_illustrations" ON illustrations;
CREATE POLICY "anon_update_illustrations"
  ON illustrations FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_illustrations" ON illustrations;
CREATE POLICY "anon_delete_illustrations"
  ON illustrations FOR DELETE
  TO anon, authenticated USING (true);

-- Create the storage bucket for image files
INSERT INTO storage.buckets (id, name, public)
VALUES ('illustrations', 'illustrations', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: allow anyone to upload, read, and delete files
DROP POLICY IF EXISTS "anon_upload_illustrations" ON storage.objects;
CREATE POLICY "anon_upload_illustrations"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'illustrations');

DROP POLICY IF EXISTS "anon_read_illustrations" ON storage.objects;
CREATE POLICY "anon_read_illustrations"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'illustrations');

DROP POLICY IF EXISTS "anon_delete_illustrations_storage" ON storage.objects;
CREATE POLICY "anon_delete_illustrations_storage"
  ON storage.objects FOR DELETE
  TO anon, authenticated
  USING (bucket_id = 'illustrations');
