/** The zoom of the PDF preview: fitted to the panel, or a percentage of the real size of the page. */
export type PdfPreviewZoom = "fit" | "fit-width" | number;

const CSS_PIXELS_PER_INCH = 96;
export const POINTS_PER_INCH = 72;

/** Whether a monitor may really have this resolution: some of them report nonsense. */
export function isPlausibleDpi(dpi: number): boolean {
  return dpi >= 50 && dpi <= 600;
}

/**
 * CSS pixels per real inch of a screen with the `dpi` resolution (physical pixels per inch).
 * If it is unknown, the nominal value of CSS is used, which is rarely the real one.
 */
export function cssPixelsPerInch(dpi: number | undefined, devicePixelRatio: number): number {
  return dpi === undefined ? CSS_PIXELS_PER_INCH : dpi / devicePixelRatio;
}

/** The zoom levels that the zoom in/out buttons step through, in percent. */
export const PDF_PREVIEW_ZOOM_STEPS: readonly number[] = [10, 25, 50, 75, 100, 125, 150, 200, 300, 400, 600, 800];
export const PDF_PREVIEW_MIN_ZOOM = 10;
export const PDF_PREVIEW_MAX_ZOOM = 800;

/** The largest image the preview renders, in pixels: limits the memory used for large pages at high zoom. */
export const PDF_PREVIEW_MAX_PIXELS = 40_000_000;

export function clampPdfPreviewZoom(percent: number): number {
  return Math.min(Math.max(percent, PDF_PREVIEW_MIN_ZOOM), PDF_PREVIEW_MAX_ZOOM);
}

/** The zoom after turning the mouse wheel by one notch: changes by 1%. */
export function wheelPdfPreviewZoom(percent: number, deltaY: number): number {
  return clampPdfPreviewZoom(Math.round(percent) - Math.sign(deltaY));
}

/** How far (in pixels) the wheel must be turned to turn a page: less than a notch, but more than a jitter of a smooth wheel. */
const PAGE_WHEEL_DELTA = 50;
/** The shortest time between page turns, in milliseconds, so a single swipe on a touchpad doesn't skip pages. */
const PAGE_WHEEL_INTERVAL = 200;

/** The scroll position of the preview. */
export interface PreviewScroll {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

/**
 * Creates a handler of the mouse wheel over the preview, which tells when to turn the page.
 * A page higher than the viewport is scrolled to its edge first.
 * @returns A function returning `1` for the next page, `-1` for the previous one, `0` to let the page scroll or stay.
 */
export function createPageWheel() {
  let turned = 0;
  let lastTurn = -Infinity;

  return (deltaY: number, scroll: PreviewScroll, time: number): 1 | 0 | -1 => {
    const room = deltaY > 0 ? scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop : scroll.scrollTop;
    // Positions are fractional on scaled displays.
    if (room > 1) {
      turned = 0;
      return 0;
    }

    if (time - lastTurn < PAGE_WHEEL_INTERVAL) return 0;
    if (Math.sign(deltaY) !== Math.sign(turned)) turned = 0;
    turned += deltaY;
    if (Math.abs(turned) < PAGE_WHEEL_DELTA) return 0;

    turned = 0;
    lastTurn = time;
    return deltaY > 0 ? 1 : -1;
  };
}

/** The next zoom step above (`direction` 1) or below (-1) the current zoom in percent. */
export function nextPdfPreviewZoom(percent: number, direction: 1 | -1): number {
  if (direction > 0) return PDF_PREVIEW_ZOOM_STEPS.find((step) => step > percent + 0.5) ?? PDF_PREVIEW_MAX_ZOOM;
  return [...PDF_PREVIEW_ZOOM_STEPS].reverse().find((step) => step < percent - 0.5) ?? PDF_PREVIEW_MIN_ZOOM;
}

/**
 * The scale of the preview, in CSS pixels per point, for a page of `page` size (points)
 * shown in a viewport of `viewport` size (CSS pixels, without the padding).
 * `pxPerInch` is the resolution of the screen: at 100%, the page has its real size.
 */
export function pdfPreviewScale(
  zoom: PdfPreviewZoom,
  page: { width: number; height: number },
  viewport: { width: number; height: number },
  pxPerInch: number,
): number {
  const width = Math.max(1, viewport.width);
  const height = Math.max(1, viewport.height);
  if (zoom === "fit") return Math.min(width / page.width, height / page.height);
  if (zoom === "fit-width") return width / page.width;
  return (clampPdfPreviewZoom(zoom) / 100) * (pxPerInch / POINTS_PER_INCH);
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
