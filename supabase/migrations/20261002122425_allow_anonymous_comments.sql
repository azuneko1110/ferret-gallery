/*
# Allow unauthenticated visitors to post comments

## Summary
Changes the `comments` table so that `user_id` is nullable, enabling
unauthenticated (anonymous) visitors to post comments. When `user_id`
is NULL the comment is displayed as "Anonymous". Adds a new INSERT
policy for the `anon` role and grants the necessary table privilege.

## Modified Tables
- `comments`
  - `user_id` changed from `NOT NULL` to nullable (dropped NOT NULL constraint)
  - Default changed: no longer defaults to `auth.uid()` (anonymous inserts have no auth session)

## Security (RLS)
- New INSERT policy `anon_insert_comments` allowing `anon` role to insert
  comments only when `user_id IS NULL`.
- Existing `insert_own_comments` policy for authenticated users unchanged.
- SELECT, UPDATE, DELETE policies unchanged.

## Notes
1. Existing rows with `user_id` values are unaffected — the column still
   accepts UUID values, it simply now also accepts NULL.
2. The foreign key to `auth.users` is retained; NULL user_id values do not
   violate a nullable FK.
3. Anonymous comments cannot be edited or deleted by the visitor (no
   `user_id` to match against `auth.uid()`), so UPDATE/DELETE policies
   naturally reject them.
*/

ALTER TABLE comments ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE comments ALTER COLUMN user_id DROP DEFAULT;

GRANT INSERT ON comments TO anon;

DROP POLICY IF EXISTS "anon_insert_comments" ON comments;
CREATE POLICY "anon_insert_comments"
  ON comments FOR INSERT
  TO anon
  WITH CHECK (user_id IS NULL);
