/**
 * Builds a WebP render-transform URL from a Supabase Storage public URL.
 * Render transforms never upscale, so requests larger than the original return the original size.
 */
function transformedUrl(originalUrl: string, width: number, quality: number): string {
  if (!originalUrl) return originalUrl;
  return (
    originalUrl.replace('/storage/v1/object/public/', '/storage/v1/render/image/public/') +
    `?width=${width}&quality=${quality}&resize=contain&format=webp`
  );
}

export const THUMBNAIL_WIDTH = 400;
export const PREVIEW_WIDTH = 1200;

export function thumbnailUrl(originalUrl: string): string {
  return transformedUrl(originalUrl, THUMBNAIL_WIDTH, 80);
}

export function previewUrl(originalUrl: string): string {
  return transformedUrl(originalUrl, PREVIEW_WIDTH, 80);
}
