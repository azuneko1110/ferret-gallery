/*
  # Narrow the rating insert grant to the columns the application writes

  1. Why
     The INSERT grant on `ratings` covered every column, including the hidden
     `anonymous_visitor_id`. A signed-in user could insert their own rating row
     while attaching another visitor's identifier to it, occupying that visitor's
     unique slot, and could forge `created_at` / `updated_at`.

  2. Changes
     - INSERT privilege on `public.ratings` is re-granted at column level for
       `illustration_id`, `rating` and `user_id` only.

  3. Security
     - No policy is changed; `insert_own_ratings` still requires
       `auth.uid() = user_id`.
     - Anonymous ratings are unaffected: they are written by the
       `rate_illustration_anonymously` SECURITY DEFINER function, which runs with
       the table owner's privileges.
*/

REVOKE INSERT ON public.ratings FROM anon, authenticated;
GRANT INSERT (illustration_id, rating, user_id) ON public.ratings TO authenticated;
