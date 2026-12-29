import { describe, expect, test } from "vitest";

import {
  clampPdfPreviewZoom,
  cssPixelsPerInch,
  nextPdfPreviewZoom,
  PDF_PREVIEW_MAX_PIXELS,
  pdfPreviewPixelPerPt,
  pdfPreviewScale,
  wheelPdfPreviewZoom,
  createPageWheel,
} from "./index.ts";

const a4 = { width: 595, height: 842 };

describe("nextPdfPreviewZoom", () => {
  test("steps up and down through the zoom levels", () => {
    expect(nextPdfPreviewZoom(100, 1)).toBe(125);
    expect(nextPdfPreviewZoom(100, -1)).toBe(75);
    expect(nextPdfPreviewZoom(63, 1)).toBe(75);
    expect(nextPdfPreviewZoom(63, -1)).toBe(50);
  });

  test("stays within the bounds", () => {
    expect(nextPdfPreviewZoom(800, 1)).toBe(800);
    expect(nextPdfPreviewZoom(10, -1)).toBe(10);
    expect(clampPdfPreviewZoom(5000)).toBe(800);
  });
});

describe("pdfPreviewScale", () => {
  test("fits the page into the viewport", () => {
    expect(pdfPreviewScale("fit", a4, { width: 1190, height: 842 }, 96)).toBe(1);
    expect(pdfPreviewScale("fit-width", a4, { width: 1190, height: 842 }, 96)).toBe(2);
  });

  test("100% is the real size of the page", () => {
    // A 14" Full HD laptop has 157 pixels per inch: A4 is 8.27 inches wide.
    const scale = pdfPreviewScale(100, a4, { width: 100, height: 100 }, cssPixelsPerInch(157, 1));
    expect((a4.width * scale) / 157).toBeCloseTo(8.264, 2);
    expect(pdfPreviewScale(200, a4, { width: 100, height: 100 }, 157)).toBeCloseTo(2 * scale);
  });
});

describe("cssPixelsPerInch", () => {
  test("takes the scaling of the system into account", () => {
    expect(cssPixelsPerInch(157, 1.25)).toBeCloseTo(125.6);
    expect(cssPixelsPerInch(undefined, 1.25)).toBe(96);
  });
});

describe("wheelPdfPreviewZoom", () => {
  test("changes the zoom by 1%", () => {
    expect(wheelPdfPreviewZoom(100, -100)).toBe(101);
    expect(wheelPdfPreviewZoom(100, 100)).toBe(99);
    expect(wheelPdfPreviewZoom(10, 100)).toBe(10);
  });
});

describe("createPageWheel", () => {
  const fits = { scrollTop: 0, clientHeight: 500, scrollHeight: 500 };

  test("turns a page which fits by a notch in both directions", () => {
    const wheel = createPageWheel();
    expect(wheel(100, fits, 0)).toBe(1);
    expect(wheel(-100, fits, 300)).toBe(-1);
  });

  test("lets a high page scroll to its edge first", () => {
    const wheel = createPageWheel();
    expect(wheel(100, { ...fits, scrollHeight: 900 }, 0)).toBe(0);
    expect(wheel(100, { ...fits, scrollTop: 399.5, scrollHeight: 900 }, 300)).toBe(1);
    expect(wheel(-100, { ...fits, scrollTop: 399.5, scrollHeight: 900 }, 600)).toBe(0);
  });

  test("adds up small steps and doesn't skip pages", () => {
    const wheel = createPageWheel();
    expect([1, 2, 3].map((i) => wheel(20, fits, i))).toEqual([0, 0, 1]);
    expect(wheel(100, fits, 50)).toBe(0);
    expect(wheel(100, fits, 250)).toBe(1);
  });
});

describe("pdfPreviewPixelPerPt", () => {
  test("follows the scale and the device pixel ratio, rounded to quarters", () => {
    expect(pdfPreviewPixelPerPt(1.33, a4, 1)).toBe(1.25);
    expect(pdfPreviewPixelPerPt(1.33, a4, 2)).toBe(2.75);
    expect(pdfPreviewPixelPerPt(0.2, a4, 1)).toBe(1);
  });

  test("limits the size of the image", () => {
    const page = { width: 2000, height: 3000 };
    const pixelPerPt = pdfPreviewPixelPerPt(8, page, 2);
    expect(page.width * page.height * pixelPerPt ** 2).toBeLessThanOrEqual(PDF_PREVIEW_MAX_PIXELS);
  });
});
