import { describe, expect, test } from "vitest";

import { patternImageCellSize } from "./pattern-image-size.ts";

describe("patternImageCellSize", () => {
  test("uses the regular size for usual patterns", () => {
    expect(patternImageCellSize(100, 150)).toBe(30);
  });

  test("limits the area of the image", () => {
    const cell = patternImageCellSize(500, 500);
    expect(cell).toBe(17);
    expect((500 * cell) ** 2).toBeLessThanOrEqual(80_000_000);
  });

  test("limits the side of the image", () => {
    expect(patternImageCellSize(1000, 10)).toBe(16);
  });

  test("never gets below a pixel per stitch", () => {
    expect(patternImageCellSize(50_000, 50_000)).toBe(1);
  });
});
