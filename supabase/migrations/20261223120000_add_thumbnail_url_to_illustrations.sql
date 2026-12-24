/*
  # Store self-generated image variants

  Supabase image transformations are not enabled for this project (the
  /storage/v1/render/image endpoint returns 403 FeatureNotEnabled), so the
  upload flow now generates resized WebP variants itself and stores them next
  to the original in the `illustrations` bucket:

  - thumbnail_url: ~400px wide WebP, used by grids and cards
  - preview_url:   ~1200px wide WebP, used by detail views (column already exists)

  Both columns are rendered as <img> sources for every visitor, so they get the
  same own-storage constraint as image_url. preview_url additionally accepts the
  old render-endpoint prefix, because rows written before this change still hold
  such URLs until scripts/backfill-thumbnails.ts rewrites them.

  Column-level SELECT is granted explicitly, matching preview_url.
*/

ALTER TABLE public.illustrations ADD COLUMN IF NOT EXISTS thumbnail_url text;

GRANT SELECT (thumbnail_url) ON public.illustrations TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'illustrations_thumbnail_url_own_storage'
      AND conrelid = 'public.illustrations'::regclass
  ) THEN
    ALTER TABLE public.illustrations
      ADD CONSTRAINT illustrations_thumbnail_url_own_storage
      CHECK (
        thumbnail_url IS NULL
        OR thumbnail_url LIKE 'https://ogrpwxatopsjngjnshcc.supabase.co/storage/v1/object/public/illustrations/%'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'illustrations_preview_url_own_storage'
      AND conrelid = 'public.illustrations'::regclass
  ) THEN
    ALTER TABLE public.illustrations
      ADD CONSTRAINT illustrations_preview_url_own_storage
      CHECK (
        preview_url IS NULL
        OR preview_url LIKE 'https://ogrpwxatopsjngjnshcc.supabase.co/storage/v1/object/public/illustrations/%'
        OR preview_url LIKE 'https://ogrpwxatopsjngjnshcc.supabase.co/storage/v1/render/image/public/illustrations/%'
      );
  END IF;
END $$;
