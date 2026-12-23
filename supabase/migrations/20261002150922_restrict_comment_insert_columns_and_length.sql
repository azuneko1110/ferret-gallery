/*
  # Enforce comment content limits in the database and narrow the insert grant

  1. Why
     Comment length and emptiness were only checked inside the application route
     (`/api/comments`). The `comments` table carries a direct INSERT grant for the
     `anon` and `authenticated` roles, so anyone holding the publishable anon key
     could write to the table directly and skip those checks entirely, storing
     unbounded content and forging `id`, `created_at` and `updated_at`.

  2. Changes
     - New CHECK constraint `comments_content_length`: content must be non-blank
       and at most 2000 characters, matching the limit the application enforces.
     - INSERT privilege on `comments` is re-granted at column level for the three
       columns the application actually writes (`illustration_id`, `content`,
       `user_id`). Identity and timestamp columns are now filled only by their
       column defaults.

  3. Security
     - No policy is changed. Existing read and write policies keep working.
     - Legitimate inserts from the application are unaffected: it writes exactly
       `illustration_id`, `content` and optionally `user_id`.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'comments_content_length'
  ) THEN
    ALTER TABLE public.comments
      ADD CONSTRAINT comments_content_length
      CHECK (btrim(content) <> '' AND char_length(content) <= 2000);
  END IF;
END $$;

REVOKE INSERT ON public.comments FROM anon, authenticated;
GRANT INSERT (illustration_id, content, user_id) ON public.comments TO anon, authenticated;
