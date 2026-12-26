import { describe, expect, test } from "vitest";

import { FullStitch, FullStitchKind, PaletteItem } from "~/lib/pattern/";
import type { Pattern } from "~/lib/pattern/";

import { createRecolorArea, similarColorMask, toImageArea, toPatternMask, toRecolorOptions } from "./recolor-areas.ts";

describe("recolor areas", () => {
  test("keep their place in the source image", () => {
    const crop = { x: 100, y: 50, width: 400, height: 200 };
    const points = [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
      { x: 0, y: 10 },
    ];
    const area = toImageArea([points], crop, 40, 20);
    expect(area).toEqual([
      [
        [100, 50],
        [300, 50],
        [300, 150],
        [100, 150],
      ],
    ]);
    expect(toPatternMask(area, crop, 40, 20).bounds).toEqual({ minX: 0, minY: 0, maxX: 19, maxY: 9 });
    // The pattern became twice as large.
    expect(toPatternMask(area, crop, 80, 40).bounds).toEqual({ minX: 0, minY: 0, maxX: 39, maxY: 19 });
    // The crop was reset.
    const whole = { x: 0, y: 0, width: 800, height: 400 };
    expect(toPatternMask(area, whole, 80, 40).bounds).toEqual({ minX: 10, minY: 5, maxX: 29, maxY: 14 });
  });

  test("magic wand selects connected cells of similar colors", () => {
    const palette = ["FF0000", "E01010", "0000FF"].map(
      (color, i) => new PaletteItem(i, { brand: "", number: "", name: "", color, blends: null, symbol: null }),
    );
    // Reds, a blue one, a red one behind it and an empty cell.
    const threads = [0, 1, 2, 0];
    const pattern = {
      fabric: { width: 5, height: 1 },
      palette: { items: palette },
      layers: {
        items: [
          {
            fullstitches: threads.map(
              (palindex, x) => new FullStitch({ x, y: 0, palindex, kind: FullStitchKind.Full }),
            ),
          },
        ],
      },
    } as unknown as Pattern;
    const select = (x: number, tolerance: number, contiguous?: boolean) => [
      ...similarColorMask(pattern, x, 0, tolerance, contiguous).cells,
    ];

    expect(select(0, 0)).toEqual([1, 0, 0, 0, 0]);
    expect(select(0, 0.4)).toEqual([1, 1, 0, 0, 0]);
    expect(select(0, 0.4, false)).toEqual([1, 1, 0, 1, 0]);
    expect(select(4, 0.4)).toEqual([0, 0, 0, 0, 0]);
    expect(select(5, 0.4)).toEqual([0, 0, 0, 0, 0]);
  });

  test("are skipped until they have a color", () => {
    const area = createRecolorArea([[[0, 0]]]);
    expect(toRecolorOptions([area, { ...area, color: { hex: "#FF8000", title: "" } }])).toEqual([
      { area: [[[0, 0]]], color: [255, 128, 0], strength: 1, shading: 1, shades: 5, paletteOnly: false },
    ]);
  });
});
