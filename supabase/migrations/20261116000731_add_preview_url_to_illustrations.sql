ALTER TABLE public.illustrations ADD COLUMN IF NOT EXISTS preview_url text;

GRANT SELECT (preview_url) ON public.illustrations TO anon, authenticated;
