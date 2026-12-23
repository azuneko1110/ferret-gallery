import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createServerClient } from '$lib/supabase/server';

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
];

const EXTENSION_FOR_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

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

  const contentType = (body as { contentType?: unknown })?.contentType;

  if (typeof contentType !== 'string' || !ALLOWED_MIME_TYPES.includes(contentType)) {
    throw error(400, 'Unsupported file type.');
  }

  const ext = EXTENSION_FOR_MIME[contentType];
  const fileName = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const filePath = `uploads/${fileName}`;

  const supabase = createServerClient(cookies);
  const { data, error: signedErr } = await supabase.storage
    .from('illustrations')
    .createSignedUploadUrl(filePath);

  if (signedErr || !data) {
    console.error('createSignedUploadUrl failed:', signedErr);
    throw error(500, 'Could not create upload URL.');
  }

  return json({
    signedUrl: data.signedUrl,
    path: data.path,
    token: data.token,
  });
};
