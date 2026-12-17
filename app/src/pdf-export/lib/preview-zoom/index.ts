/** The zoom of the PDF preview: fitted to the panel, or a percentage of the real size of the page. */
export type PdfPreviewZoom = "fit" | "fit-width" | number;

/** CSS pixels per typographic point at 100%: the real size of the page on the screen. */
export const PDF_PREVIEW_PX_PER_PT = 96 / 72;

/** The zoom levels that the zoom in/out buttons step through, in percent. */
export const PDF_PREVIEW_ZOOM_STEPS: readonly number[] = [10, 25, 50, 75, 100, 125, 150, 200, 300, 400, 600, 800];
export const PDF_PREVIEW_MIN_ZOOM = 10;
export const PDF_PREVIEW_MAX_ZOOM = 800;

/** The largest image the preview renders, in pixels: limits the memory used for large pages at high zoom. */
export const PDF_PREVIEW_MAX_PIXELS = 40_000_000;

export function clampPdfPreviewZoom(percent: number): number {
  return Math.min(Math.max(percent, PDF_PREVIEW_MIN_ZOOM), PDF_PREVIEW_MAX_ZOOM);
}

/** The next zoom step above (`direction` 1) or below (-1) the current zoom in percent. */
export function nextPdfPreviewZoom(percent: number, direction: 1 | -1): number {
  if (direction > 0) return PDF_PREVIEW_ZOOM_STEPS.find((step) => step > percent + 0.5) ?? PDF_PREVIEW_MAX_ZOOM;
  return [...PDF_PREVIEW_ZOOM_STEPS].reverse().find((step) => step < percent - 0.5) ?? PDF_PREVIEW_MIN_ZOOM;
}

/**
 * The scale of the preview, in CSS pixels per point, for a page of `page` size (points)
 * shown in a viewport of `viewport` size (CSS pixels, without the padding).
 */
export function pdfPreviewScale(
  zoom: PdfPreviewZoom,
  page: { width: number; height: number },
  viewport: { width: number; height: number },
): number {
  const width = Math.max(1, viewport.width);
  const height = Math.max(1, viewport.height);
  if (zoom === "fit") return Math.min(width / page.width, height / page.height);
  if (zoom === "fit-width") return width / page.width;
  return (clampPdfPreviewZoom(zoom) / 100) * PDF_PREVIEW_PX_PER_PT;
}

/**
 * The resolution to render the page at, in pixels per point: sharp on the screen at the given scale,
 * but not larger than `PDF_PREVIEW_MAX_PIXELS`. Rounded to quarters, so that small changes don't re-render.
 */
export function pdfPreviewPixelPerPt(
  scale: number,
  page: { width: number; height: number } | undefined,
  devicePixelRatio = 1,
): number {
  let pixelPerPt = Math.min(Math.max(scale * devicePixelRatio, 1), 8);
  if (page) pixelPerPt = Math.min(pixelPerPt, Math.sqrt(PDF_PREVIEW_MAX_PIXELS / (page.width * page.height)));
  return Math.max(0.25, Math.round(pixelPerPt * 4) / 4);
}
