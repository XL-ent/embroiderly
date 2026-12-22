import { describe, expect, test } from "vitest";

import { PAGE_IMAGE_MAX_PIXELS, pageImageDpi, pageImageFileName, withImageDpi } from "./index.ts";

describe("pageImageDpi", () => {
  test("is 300 for the usual papers", () => {
    expect(pageImageDpi({ width: 595, height: 842 })).toBe(300);
  });

  test("goes down for huge pages", () => {
    const page = { width: 4000, height: 5000 };
    const dpi = pageImageDpi(page);
    expect(dpi).toBeLessThan(300);
    expect(((page.width * dpi) / 72) * ((page.height * dpi) / 72)).toBeLessThanOrEqual(PAGE_IMAGE_MAX_PIXELS);
  });
});

describe("pageImageFileName", () => {
  test("has the paper and the page number", () => {
    expect(pageImageFileName("SG-01", "a4", 2, 12, "png")).toBe("SG-01-A4-02.png");
    expect(pageImageFileName("SG-01", "fit", 1, 1, "jpeg")).toBe("SG-01-Full_Chart.jpg");
  });
});

describe("withImageDpi", () => {
  test("adds a valid pHYs chunk to PNG", () => {
    const image = new Uint8Array(40).fill(7);
    const result = withImageDpi(image, "png", 300);
    const view = new DataView(result.buffer);
    expect(result).toHaveLength(40 + 21);
    expect(new TextDecoder().decode(result.subarray(37, 41))).toBe("pHYs");
    expect(view.getUint32(41)).toBe(11811);
    // The well-known checksum of this chunk for 300 dpi.
    expect(view.getUint32(50)).toBe(0x78a53f76);
    expect(result.subarray(54)).toEqual(image.subarray(33));
  });

  test("sets the density of JPEG and leaves images without JFIF as they are", () => {
    const jpeg = new Uint8Array(24);
    jpeg.set([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1]);
    const result = withImageDpi(jpeg, "jpeg", 300);
    expect([...result.subarray(13, 18)]).toEqual([1, 0x01, 0x2c, 0x01, 0x2c]);

    const other = new Uint8Array(24);
    expect(withImageDpi(other, "jpeg", 300)).toBe(other);
  });
});
