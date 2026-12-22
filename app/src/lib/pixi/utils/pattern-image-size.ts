/** The size of a stitch in the image, in pixels, unless the image gets too large. */
const CELL_SIZE = 30;
/** The largest image, in pixels: limits the used memory. */
const MAX_IMAGE_PIXELS = 80_000_000;
/** The longest side of a canvas in Chromium-based webviews. */
const MAX_IMAGE_SIDE = 16_384;

/** The size of a stitch in the image of a pattern that takes `width` × `height` stitches, in whole pixels. */
export function patternImageCellSize(width: number, height: number): number {
  const bySide = MAX_IMAGE_SIDE / Math.max(width, height);
  const byArea = Math.sqrt(MAX_IMAGE_PIXELS / (width * height));
  return Math.max(1, Math.floor(Math.min(CELL_SIZE, bySide, byArea)));
}
