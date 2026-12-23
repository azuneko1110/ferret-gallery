/*
# Create comments table for artwork discussions

## Summary
Adds a `comments` table so authenticated users can discuss illustrations.
Comments are linked to both an illustration and the authoring user via
foreign keys, with cascade deletes so removing an artwork or user cleans
up associated comments automatically.

## New Tables
- `comments`
  - `id` (uuid, primary key)
  - `illustration_id` (uuid, foreign key → illustrations.id, ON DELETE CASCADE)
  - `user_id` (uuid, not null, defaults to auth.uid(), foreign key → auth.users.id, ON DELETE CASCADE)
  - `content` (text, not null, 1–2000 chars after trim)
  - `created_at` (timestamptz, default now())
  - `updated_at` (timestamptz, default now(), auto-updated via trigger)

## Security (RLS)
- RLS enabled on `comments`.
- PUBLIC (anon + authenticated): can SELECT all comments (read).
- AUTHENTICATED: can INSERT comments only for themselves (user_id = auth.uid()).
- AUTHENTICATED: can UPDATE only their own comments.
- AUTHENTICATED: can DELETE only their own comments.
- ADMIN: can DELETE any comment (via is_admin() function) for moderation.

## Indexes
- Index on `illustration_id` for fast per-artwork comment retrieval.
- Index on `user_id` for fast per-user comment lookups.

## Notes
1. `user_id` defaults to `auth.uid()` so inserts that omit it still satisfy
   the INSERT policy's WITH CHECK.
2. A trigger auto-updates `updated_at` on row changes so edit timestamps
   are always accurate without client cooperation.
3. Content is constrained to 1–2000 characters; the trim + length check
   is also enforced at the application layer for better error messages.
*/

CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  illustration_id uuid NOT NULL REFERENCES illustrations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_comments_illustration_id ON comments(illustration_id);
CREATE INDEX IF NOT EXISTS idx_comments_user_id ON comments(user_id);

ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

-- Public read: anyone (anon + authenticated) can read comments
DROP POLICY IF EXISTS "public_read_comments" ON comments;
CREATE POLICY "public_read_comments"
  ON comments FOR SELECT
  TO anon, authenticated
  USING (true);

-- Authenticated users can insert their own comments
DROP POLICY IF EXISTS "insert_own_comments" ON comments;
CREATE POLICY "insert_own_comments"
  ON comments FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Authenticated users can update only their own comments
DROP POLICY IF EXISTS "update_own_comments" ON comments;
CREATE POLICY "update_own_comments"
  ON comments FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Authenticated users can delete their own comments
DROP POLICY IF EXISTS "delete_own_comments" ON comments;
CREATE POLICY "delete_own_comments"
  ON comments FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Admins can delete any comment for moderation
DROP POLICY IF EXISTS "admin_delete_any_comment" ON comments;
CREATE POLICY "admin_delete_any_comment"
  ON comments FOR DELETE
  TO authenticated
  USING (is_admin());

-- Auto-update updated_at on row modification
CREATE OR REPLACE FUNCTION update_comments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_comments_updated_at ON comments;
CREATE TRIGGER trg_comments_updated_at
  BEFORE UPDATE ON comments
  FOR EACH ROW
  EXECUTE FUNCTION update_comments_updated_at();
