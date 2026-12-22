import { sanitizeFileName } from "../file-names/";
import type { PdfPaper } from "../settings/";

/** The formats a page can be saved in: PNG goes without the page background, JPEG with a white one. */
export type PageImageFormat = "png" | "jpeg";

export const PAGE_IMAGE_DPI = 300;

/** The largest image to export, in pixels: limits the memory used for the one-page charts of large patterns. */
export const PAGE_IMAGE_MAX_PIXELS = 80_000_000;

const POINTS_PER_INCH = 72;

/** The resolution to export a page of the `page` size (points) at: 300 dpi, or less if the image gets too large. */
export function pageImageDpi(page: { width: number; height: number }): number {
  const area = (page.width / POINTS_PER_INCH) * (page.height / POINTS_PER_INCH);
  return Math.min(PAGE_IMAGE_DPI, Math.floor(Math.sqrt(PAGE_IMAGE_MAX_PIXELS / area)));
}

export function dpiToPixelPerPt(dpi: number): number {
  return dpi / POINTS_PER_INCH;
}

const PAPER_SUFFIXES: Readonly<Record<PdfPaper, string>> = Object.freeze({
  a4: "A4",
  "us-letter": "US_Letter",
  fit: "Full_Chart",
});

/** The name of the image file: `<SKU or title>-<paper>-<page>.<extension>`, without the number for a single page. */
export function pageImageFileName(
  base: string,
  paper: PdfPaper,
  page: number,
  totalPages: number,
  format: PageImageFormat,
): string {
  const number = totalPages > 1 ? `-${String(page).padStart(String(totalPages).length, "0")}` : "";
  return `${sanitizeFileName(base)}-${PAPER_SUFFIXES[paper]}${number}.${format === "jpeg" ? "jpg" : "png"}`;
}

/** Stores the resolution in the image, so that it is printed and placed at the real size of the page. */
export function withImageDpi(image: Uint8Array, format: PageImageFormat, dpi: number): Uint8Array {
  return format === "png" ? withPngDpi(image, dpi) : withJpegDpi(image, dpi);
}

/** The PNG signature and the `IHDR` chunk, which is always the first one. */
const PNG_HEADER_LENGTH = 8 + 25;
const INCHES_PER_METER = 1 / 0.0254;

function withPngDpi(image: Uint8Array, dpi: number): Uint8Array {
  // The `pHYs` chunk: length, type, pixels per meter by X and Y, the unit (meter), checksum.
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set(new TextEncoder().encode("pHYs"), 4);
  view.setUint32(8, Math.round(dpi * INCHES_PER_METER));
  view.setUint32(12, Math.round(dpi * INCHES_PER_METER));
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4, 17)));

  const result = new Uint8Array(image.length + chunk.length);
  result.set(image.subarray(0, PNG_HEADER_LENGTH));
  result.set(chunk, PNG_HEADER_LENGTH);
  result.set(image.subarray(PNG_HEADER_LENGTH), PNG_HEADER_LENGTH + chunk.length);
  return result;
}

function withJpegDpi(image: Uint8Array, dpi: number): Uint8Array {
  // The image starts with the SOI marker followed by the JFIF segment, which has the density at fixed positions.
  const hasJfif = image[2] === 0xff && image[3] === 0xe0 && image[6] === 0x4a && image[7] === 0x46;
  if (!hasJfif) return image;

  const result = image.slice();
  const view = new DataView(result.buffer);
  result[13] = 1; // Pixels per inch.
  view.setUint16(14, dpi);
  view.setUint16(16, dpi);
  return result;
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
