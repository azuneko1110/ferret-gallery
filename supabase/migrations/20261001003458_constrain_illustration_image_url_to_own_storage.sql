/*
  # Constrain illustration image addresses to this project's own storage

  The image_url column is rendered as an <img> source for every visitor,
  including anonymous ones. Previously any value could be written through the
  Data API, letting a privileged caller point every visitor's browser at a
  host they control. The upload flow now derives the URL server-side; this
  constraint makes the database enforce the same rule.

  NULL remains allowed because the column is nullable.
  All existing rows already satisfy this prefix.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'illustrations_image_url_own_storage'
      AND conrelid = 'public.illustrations'::regclass
  ) THEN
    ALTER TABLE public.illustrations
      ADD CONSTRAINT illustrations_image_url_own_storage
      CHECK (
        image_url IS NULL
        OR image_url LIKE 'https://ogrpwxatopsjngjnshcc.supabase.co/storage/v1/object/public/illustrations/%'
      );
  END IF;
END $$;
