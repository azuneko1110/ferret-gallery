/**
 * Picks the best stored image for a given use.
 *
 * Supabase image transformations (/storage/v1/render/image) are not enabled for
 * this project and return 403, so resized WebP variants are generated at upload
 * time (see src/lib/server/imageVariants.ts) and stored as thumbnail_url /
 * preview_url. The server maps these to same-origin cached WebP paths before rendering.
 */

export interface ImageSources {
  image_url: string;
  thumbnail_url?: string | null;
  preview_url?: string | null;
}

/** Rows written before self-generated variants stored a render-endpoint URL here. */
function isStoredVariant(url: string | null | undefined): url is string {
  return !!url && !url.includes('/storage/v1/render/image/');
}

/** ~480px WebP for grids and cards. */
export function thumbnailUrl(image: ImageSources): string {
  return isStoredVariant(image.thumbnail_url) ? image.thumbnail_url : image.image_url;
}

/** ~1200px WebP for detail views. */
export function previewUrl(image: ImageSources): string {
  return isStoredVariant(image.preview_url) ? image.preview_url : image.image_url;
}
