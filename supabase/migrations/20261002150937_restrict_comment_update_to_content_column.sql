/*
  # Restrict comment updates to the content column

  1. Why
     The `update_own_comments` policy checks row ownership, but the UPDATE grant
     covered every column. A signed-in user could therefore edit their own
     comment row and at the same time move it to a different artwork
     (`illustration_id`) or forge its `created_at` / `updated_at` timestamps,
     which decide the order comments are displayed in.

  2. Changes
     - UPDATE privilege on `public.comments` is re-granted at column level for
       `content` only. The `updated_at` stamp continues to be maintained by the
       existing BEFORE UPDATE trigger.

  3. Security
     - No policy is changed; ownership is still enforced by `update_own_comments`.
     - The application only ever updates `content`, so editing keeps working.
*/

REVOKE UPDATE ON public.comments FROM anon, authenticated;
GRANT UPDATE (content) ON public.comments TO authenticated;
