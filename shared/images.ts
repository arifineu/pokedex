export const IMAGE_WIDTHS = [96, 200, 475] as const;
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

/** BFF URL for a resized WebP (relative, same origin). */
export function imagePath(id: number, w: ImageWidth): string {
  return `/api/images/pokemon/${id}?w=${w}`;
}

const ARTWORK_BASE =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

/**
 * Absolute PNG of the official artwork: the BFF's image source, and og:image
 * directly (several link-preview crawlers can't read WebP).
 */
export function officialArtworkUrl(id: number): string {
  return `${ARTWORK_BASE}/${id}.png`;
}
