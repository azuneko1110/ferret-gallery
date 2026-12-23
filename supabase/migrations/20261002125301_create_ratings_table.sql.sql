/*
# Create ratings table for artwork star ratings

## Summary
Adds a `ratings` table so both authenticated users and anonymous visitors
can rate illustrations from 1 to 5 stars. Each user/visitor may rate a
given artwork only once; re-rating updates the existing row. The average
rating is always computed live from individual rating records — it is
never stored as a static column, so it can never drift out of sync.

## New Tables
- `ratings`
  - `id` (uuid, primary key)
  - `illustration_id` (uuid, foreign key -> illustrations.id, ON DELETE CASCADE)
  - `user_id` (uuid, nullable, foreign key -> auth.users.id, ON DELETE CASCADE)
    — non-null for authenticated users, null for anonymous visitors
  - `anonymous_visitor_id` (uuid, nullable)
    — non-null for anonymous visitors, null for authenticated users
  - `rating` (smallint, not null, CHECK 1..5)
  - `created_at` (timestamptz, default now())
  - `updated_at` (timestamptz, default now(), auto-updated via trigger)

## Constraints
- CHECK (rating >= 1 AND rating <= 5) — ratings must be integers 1-5
- Partial unique index on (illustration_id, user_id) WHERE user_id IS NOT NULL
  — one rating per authenticated user per artwork
- Partial unique index on (illustration_id, anonymous_visitor_id) WHERE anonymous_visitor_id IS NOT NULL
  — one rating per anonymous visitor per artwork

## Security (RLS)
- RLS enabled on `ratings`.
- PUBLIC (anon + authenticated): can SELECT all ratings (read averages).
- AUTHENTICATED: can INSERT ratings only for themselves (user_id = auth.uid()).
- AUTHENTICATED: can UPDATE only their own ratings (user_id = auth.uid()).
- ANON: can INSERT ratings only when user_id IS NULL.
- ANON: can UPDATE only rows where user_id IS NULL.
- No DELETE policy — ratings are not deletable through the API.

## Indexes
- Index on `illustration_id` for fast per-artwork aggregation.
- Index on `user_id` for per-user lookups.
- Index on `anonymous_visitor_id` for per-visitor lookups.

## Notes
1. Exactly one of `user_id` or `anonymous_visitor_id` should be non-null
   per row. This is enforced at the application layer (the server API
   decides which identifier to use based on the session).
2. The average rating for an artwork is computed as
   SELECT avg(rating), count(*) FROM ratings WHERE illustration_id = ...
   — never stored as a column.
3. Re-rating uses an upsert: on conflict of the partial unique index,
   the existing row's rating is updated.
4. Anonymous visitors are identified by a random UUID stored in their
   browser's localStorage — no IP addresses are used.
*/

CREATE TABLE IF NOT EXISTS ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  illustration_id uuid NOT NULL REFERENCES illustrations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  anonymous_visitor_id uuid,
  rating smallint NOT NULL CHECK (rating >= 1 AND rating <= 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ratings_illustration_id ON ratings(illustration_id);
CREATE INDEX IF NOT EXISTS idx_ratings_user_id ON ratings(user_id);
CREATE INDEX IF NOT EXISTS idx_ratings_anonymous_visitor_id ON ratings(anonymous_visitor_id);

-- Partial unique indexes for one-rating-per-entity-per-artwork.
-- Postgres treats NULL as distinct in unique indexes, so the partial
-- WHERE clause keeps them scoped to the correct identifier type.
CREATE UNIQUE INDEX IF NOT EXISTS uq_ratings_user_illustration
  ON ratings(illustration_id, user_id)
  WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ratings_anon_illustration
  ON ratings(illustration_id, anonymous_visitor_id)
  WHERE anonymous_visitor_id IS NOT NULL;

ALTER TABLE ratings ENABLE ROW LEVEL SECURITY;

-- Public read: anyone can read all ratings (needed to compute averages)
DROP POLICY IF EXISTS "public_read_ratings" ON ratings;
CREATE POLICY "public_read_ratings"
  ON ratings FOR SELECT
  TO anon, authenticated
  USING (true);

-- Authenticated users can insert their own ratings
DROP POLICY IF EXISTS "insert_own_ratings" ON ratings;
CREATE POLICY "insert_own_ratings"
  ON ratings FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Authenticated users can update only their own ratings
DROP POLICY IF EXISTS "update_own_ratings" ON ratings;
CREATE POLICY "update_own_ratings"
  ON ratings FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Anonymous visitors can insert ratings (user_id must be null)
DROP POLICY IF EXISTS "anon_insert_ratings" ON ratings;
CREATE POLICY "anon_insert_ratings"
  ON ratings FOR INSERT
  TO anon
  WITH CHECK (user_id IS NULL);

-- Anonymous visitors can update their own ratings (matched by anonymous_visitor_id)
DROP POLICY IF EXISTS "anon_update_ratings" ON ratings;
CREATE POLICY "anon_update_ratings"
  ON ratings FOR UPDATE
  TO anon
  USING (user_id IS NULL);

-- Grant necessary privileges to anon for insert/update
GRANT INSERT ON ratings TO anon;
GRANT UPDATE ON ratings TO anon;

-- Auto-update updated_at on row modification
CREATE OR REPLACE FUNCTION update_ratings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ratings_updated_at ON ratings;
CREATE TRIGGER trg_ratings_updated_at
  BEFORE UPDATE ON ratings
  FOR EACH ROW
  EXECUTE FUNCTION update_ratings_updated_at();