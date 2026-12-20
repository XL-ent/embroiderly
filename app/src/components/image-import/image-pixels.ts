/** Helpers to read source image pixels on the frontend (background color detection and eyedropper). */

export type Rgb = [number, number, number];

interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Decodes an image file into its pixels. */
export async function loadImagePixels(file: Blob): Promise<ImageData> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0);
    return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

/** Returns the color of the pixel at the given position, or `undefined` if it is transparent. */
export function pickPixelColor(pixels: ImageData, x: number, y: number): Rgb | undefined {
  const px = Math.min(Math.max(Math.floor(x), 0), pixels.width - 1);
  const py = Math.min(Math.max(Math.floor(y), 0), pixels.height - 1);
  const i = (py * pixels.width + px) * 4;
  const { data } = pixels;
  if (data[i + 3]! < 128) return undefined;
  return [data[i]!, data[i + 1]!, data[i + 2]!];
}

/**
 * Guesses the background color as the most common opaque color on the border of the area.
 * Similar colors are grouped together, so JPEG noise doesn't matter.
 */
export function detectBackgroundColor(pixels: ImageData, area?: CropArea): Rgb | undefined {
  const {
    x: x0,
    y: y0,
    width: areaWidth,
    height: areaHeight,
  } = area ?? {
    x: 0,
    y: 0,
    width: pixels.width,
    height: pixels.height,
  };
  const buckets = new Map<number, { count: number; sum: Rgb }>();
  const { data, width } = pixels;

  function add(x: number, y: number) {
    const i = (y * width + x) * 4;
    if (data[i + 3]! < 128) return;
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { count: 0, sum: [0, 0, 0] };
    bucket.count++;
    bucket.sum[0] += r;
    bucket.sum[1] += g;
    bucket.sum[2] += b;
    buckets.set(key, bucket);
  }

  const x1 = x0 + areaWidth - 1;
  const y1 = y0 + areaHeight - 1;
  for (let x = x0; x <= x1; x++) {
    add(x, y0);
    add(x, y1);
  }
  for (let y = y0; y <= y1; y++) {
    add(x0, y);
    add(x1, y);
  }

  let best: { count: number; sum: Rgb } | undefined;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) best = bucket;
  }
  if (!best) return undefined;
  return best.sum.map((c) => Math.round(c / best.count)) as Rgb;
}

/** Converts a color to a hex string without `#` (the `InputColor` format). */
export function rgbToHex(color: Rgb): string {
  return color.map((c) => c.toString(16).padStart(2, "0").toUpperCase()).join("");
}

/** Converts a hex string (with or without `#`) to a color. */
export function hexToRgb(hex: string): Rgb {
  const value = hex.replace(/^#/u, "").padEnd(6, "0");
  return [0, 2, 4].map((i) => Number.parseInt(value.slice(i, i + 2), 16) || 0) as Rgb;
}
