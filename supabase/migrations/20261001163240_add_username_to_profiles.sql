/*
# Add username column to profiles and update auto-profile trigger

## Summary
Switches the authentication system from email-based to username-based login.
Supabase Auth still requires an email internally, so a fake internal email
of the form `username@ferretgallery.local` is generated for each account.
The user only ever sees and types their username.

## Changes to existing tables
- `profiles`: adds `username` column (text, unique, not null after backfill).
  Existing rows are backfilled by deriving a username from the local part
  of their current email (before the @). If collisions occur during backfill,
  a numeric suffix is appended to make each username unique.

## Trigger changes
- `handle_new_user()` is updated to read the username from
  `raw_app_meta_data->>'username'` on the new auth.users row and store it
  in the profiles table. This works because the admin account-creation
  flow sets app metadata with the chosen username.

## Security
- No RLS policy changes — profiles visibility stays exactly as before.
- A unique constraint on `username` prevents duplicate usernames at the
  database level, regardless of how the row is created.

## Notes
1. The `email` column in `profiles` is kept for backward compatibility;
   newly created accounts will have a fake internal email there. The
   `username` column is now the canonical display name.
2. The unique constraint is added in two steps: first add the column as
   nullable, backfill, then set NOT NULL and add the constraint. This
   is safe for existing data.
3. Username validation (length, character set) is enforced at the
   application layer (admin panel server action) before account creation.
*/

-- Step 1: Add the username column as nullable so we can backfill
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS username text;

-- Step 2: Backfill existing rows from the email local part
-- Derive username from the part before @, lowercased, sanitized.
-- Append a numeric suffix if a collision is detected.
DO $$
DECLARE
  r RECORD;
  base_name text;
  final_name text;
  suffix int;
BEGIN
  FOR r IN SELECT id, email FROM profiles WHERE username IS NULL LOOP
    base_name := lower(split_part(r.email, '@', 1));
    -- Sanitize: keep only alphanumerics and underscores
    base_name := regexp_replace(base_name, '[^a-z0-9_]', '', 'g');
    -- Ensure minimum length
    IF length(base_name) < 3 THEN
      base_name := 'user_' || r.id::text;
      base_name := regexp_replace(base_name, '[^a-z0-9_]', '', 'g');
    END IF;
    -- Truncate to 30 chars
    base_name := left(base_name, 30);

    final_name := base_name;
    suffix := 0;
    -- Find a unique username
    WHILE EXISTS (SELECT 1 FROM profiles WHERE username = final_name) LOOP
      suffix := suffix + 1;
      final_name := left(base_name, 30 - length(suffix::text)) || suffix::text;
    END LOOP;

    UPDATE profiles SET username = final_name WHERE id = r.id;
  END LOOP;
END $$;

-- Step 3: Set NOT NULL and add unique constraint
ALTER TABLE profiles ALTER COLUMN username SET NOT NULL;

-- Drop first for idempotency, then create
DROP INDEX IF EXISTS profiles_username_key;
CREATE UNIQUE INDEX profiles_username_key ON profiles (username);

-- Step 4: Update the handle_new_user trigger to use app metadata username
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  chosen_username text;
  base_name text;
  final_name text;
  suffix int;
BEGIN
  -- Read username from app metadata (set by the admin create-user flow)
  chosen_username := new.raw_app_meta_data->>'username';

  IF chosen_username IS NULL OR length(chosen_username) < 3 THEN
    -- Fallback: derive from email local part
    chosen_username := lower(split_part(new.email, '@', 1));
    chosen_username := regexp_replace(chosen_username, '[^a-z0-9_]', '', 'g');
    IF length(chosen_username) < 3 THEN
      chosen_username := 'user_' || new.id::text;
    END IF;
  END IF;

  base_name := left(chosen_username, 30);
  final_name := base_name;
  suffix := 0;

  -- Ensure uniqueness
  WHILE EXISTS (SELECT 1 FROM profiles WHERE username = final_name) LOOP
    suffix := suffix + 1;
    final_name := left(base_name, 30 - length(suffix::text)) || suffix::text;
  END LOOP;

  INSERT INTO public.profiles (id, email, role, username)
  VALUES (new.id, new.email, 'user', final_name);

  RETURN new;
END;
$$;
