/*
# Allow public (anon) read access to illustrations

The gallery and home page need to show illustrations to all visitors,
including those who are not logged in. Currently the only SELECT policy
on illustrations is scoped to `authenticated`, so anonymous visitors
see zero images.

1. Security changes
- Add a SELECT policy for the `anon` role on `illustrations` so public
  visitors can browse the gallery.
- Keep the existing `authenticated` SELECT policy as-is.
*/

DROP POLICY IF EXISTS "anon_select_illustrations" ON illustrations;
CREATE POLICY "anon_select_illustrations"
ON illustrations FOR SELECT
TO anon
USING (true);