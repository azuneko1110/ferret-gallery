import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createServerClient } from '$lib/supabase/server';
import { generateVariantsFor } from '$lib/server/imageVariants';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

const MAX_TITLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 5000;
const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 50;

function isOwnStorageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.origin === SUPABASE_URL &&
      parsed.pathname.startsWith('/storage/v1/object/public/illustrations/')
    );
  } catch {
    return false;
  }
}

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  if (!locals.user || locals.role !== 'admin') {
    throw error(403, 'Admin access required.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw error(400, 'Invalid request.');
  }

  const title = (body as { title?: unknown })?.title;
  const description = (body as { description?: unknown })?.description;
  const tags = (body as { tags?: unknown })?.tags;
  const storagePath = (body as { storagePath?: unknown })?.storagePath;

  if (typeof title !== 'string' || !title || title.length > MAX_TITLE_LENGTH) {
    throw error(400, 'Please enter a title of up to 200 characters.');
  }

  const descStr =
    typeof description === 'string' ? description.trim() : '';
  if (descStr.length > MAX_DESCRIPTION_LENGTH) {
    throw error(400, 'The description is too long.');
  }

  if (!Array.isArray(tags) || tags.length === 0) {
    throw error(400, 'Please add at least one tag.');
  }

  const tagsArray = tags
    .filter((t): t is string => typeof t === 'string')
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && t.length <= MAX_TAG_LENGTH)
    .slice(0, MAX_TAGS);

  if (tagsArray.length === 0) {
    throw error(400, 'Please add at least one tag.');
  }

  if (typeof storagePath !== 'string' || !storagePath.startsWith('uploads/')) {
    throw error(400, 'Invalid storage path.');
  }

  const supabase = createServerClient(cookies);

  // Verify the file actually exists in storage before creating the DB record
  const { data: fileInfo, error: statErr } = await supabase.storage
    .from('illustrations')
    .list('uploads', {
      search: storagePath.replace('uploads/', ''),
      limit: 1,
    });

  if (statErr || !fileInfo || fileInfo.length === 0) {
    throw error(400, 'The uploaded file could not be found. Please try again.');
  }

  const { data: publicUrlData } = supabase.storage
    .from('illustrations')
    .getPublicUrl(storagePath);

  const imageUrl = publicUrlData.publicUrl;
  if (!isOwnStorageUrl(imageUrl)) {
    throw error(400, 'Invalid image URL.');
  }

  // Supabase image transforms are not enabled for this project, so resized
  // WebP variants are generated here. A failure is not fatal: the row is saved
  // without them, the UI falls back to the original, and
  // scripts/backfill-thumbnails.ts can fill them in later.
  let thumbnailUrl: string | null = null;
  let previewUrl: string | null = null;
  let variantPaths: string[] = [];
  try {
    const variants = await generateVariantsFor(supabase, storagePath);
    if (isOwnStorageUrl(variants.thumbnailUrl) && isOwnStorageUrl(variants.previewUrl)) {
      thumbnailUrl = variants.thumbnailUrl;
      previewUrl = variants.previewUrl;
    }
    variantPaths = variants.paths;
  } catch (variantErr) {
    console.error('Image variant generation failed:', variantErr);
  }

  const { error: dbError } = await supabase.from('illustrations').insert({
    title,
    description: descStr || null,
    tags: tagsArray,
    storage_path: storagePath,
    image_url: imageUrl,
    thumbnail_url: thumbnailUrl,
    preview_url: previewUrl,
  });

  if (dbError) {
    console.error('Illustration insert failed:', dbError);
    // Clean up the orphaned storage objects
    await supabase.storage.from('illustrations').remove([storagePath, ...variantPaths]);
    throw error(400, 'Could not save the artwork record.');
  }

  return json({ success: true });
};
