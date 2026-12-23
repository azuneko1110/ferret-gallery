/*
  # Stop the member directory being enumerable

  The previous policy `anon_select_profile_username` used `USING (true)` for the
  `anon` and `authenticated` roles, so any caller holding the public anon key could
  list the id and username of every account through the Data API.

  The only legitimate public use of those two columns is labelling the author of a
  comment, and every such id already belongs to the author of a world-readable
  comment. This replaces the blanket policy with one scoped to exactly that set.

  Unaffected: `select_own_profile` (a signed-in user still reads their own row),
  `admin_select_all_profiles`, and the admin screens, which read through
  `admin_list_profiles()`.
*/

DROP POLICY IF EXISTS "anon_select_profile_username" ON public.profiles;

CREATE POLICY "public_select_comment_author_profiles"
  ON public.profiles
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.comments c
      WHERE c.user_id = profiles.id
    )
  );
