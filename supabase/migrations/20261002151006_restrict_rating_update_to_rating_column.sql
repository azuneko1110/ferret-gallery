/*
  # Restrict rating updates to the rating value

  1. Why
     The `update_own_ratings` policy checks row ownership, but the UPDATE grant
     covered every column. A signed-in user could therefore re-key their own
     rating row onto another artwork, attach an arbitrary hidden visitor
     identifier to it, or forge its timestamps, all of which feed the public
     average and the administrator's rating notifications.

  2. Changes
     - UPDATE privilege on `public.ratings` is re-granted at column level for
       `rating` only. The `updated_at` stamp is maintained by the existing BEFORE
       UPDATE trigger.

  3. Security
     - No policy is changed; ownership is still enforced by `update_own_ratings`.
     - The application only ever updates `rating`, so changing a rating keeps
       working, as do anonymous rating updates made through the
       `rate_illustration_anonymously` SECURITY DEFINER function.
*/

REVOKE UPDATE ON public.ratings FROM anon, authenticated;
GRANT UPDATE (rating) ON public.ratings TO authenticated;
