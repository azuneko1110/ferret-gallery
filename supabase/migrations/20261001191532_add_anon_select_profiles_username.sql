/*
# Allow public read of profile usernames

## Purpose
Logged-out visitors viewing the artwork page could not see comment author
names because the `profiles` table had no SELECT policy for the `anon` role.
Comment usernames showed as blank, and the avatar initials fell back to "?".

## Changes
1. Security — RLS policy
   - Add `anon_select_profile_username` SELECT policy on `profiles` for
     `anon, authenticated` with `USING (true)`.
   - This is intentionally public: usernames are display names shown on
     public comments. The policy name documents the scoped intent.

2. Column privileges
   - Revoke the broad anon SELECT grant on `profiles`.
   - Grant anon SELECT on only `id` and `username` — email and role stay
     hidden from unauthenticated users.

## Notes
1. Authenticated users still have their existing policies (own profile + admin).
2. The broad `anon` SELECT grant that existed before is replaced with a
   column-restricted one, so anon can only read `id` and `username`.
*/

-- Public read policy for usernames (needed for comment author display)
DROP POLICY IF EXISTS "anon_select_profile_username" ON profiles;
CREATE POLICY "anon_select_profile_username"
ON profiles FOR SELECT
TO anon, authenticated
USING (true);

-- Restrict anon to only id + username columns
REVOKE SELECT ON profiles FROM anon;
GRANT SELECT (id, username) ON profiles TO anon;