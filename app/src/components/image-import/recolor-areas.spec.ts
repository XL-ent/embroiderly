import { describe, expect, test } from "vitest";

import { createRecolorArea, toImagePoints, toPatternPoints, toRecolorOptions } from "./recolor-areas.ts";

describe("recolor areas", () => {
  const crop = { x: 100, y: 50, width: 400, height: 200 };
  const points = [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    { x: 10, y: 10 },
  ];

  test("keep their place in the source image", () => {
    const area = toImagePoints(points, crop, 40, 20);
    expect(area).toEqual([
      [100, 50],
      [500, 50],
      [200, 150],
    ]);
    expect(toPatternPoints(area, crop, 40, 20)).toEqual(points);
    // The pattern became twice as large.
    expect(toPatternPoints(area, crop, 80, 40)[2]).toEqual({ x: 20, y: 20 });
    // The crop was reset.
    expect(toPatternPoints(area, { x: 0, y: 0, width: 800, height: 400 }, 80, 40)[2]).toEqual({ x: 20, y: 15 });
  });

  test("are skipped until they have a color", () => {
    const area = createRecolorArea([[0, 0]]);
    expect(toRecolorOptions([area, { ...area, color: { hex: "#FF8000", title: "" } }])).toEqual([
      { area: [[0, 0]], color: [255, 128, 0], strength: 1, shading: 1, shades: 5, paletteOnly: false },
    ]);
  });
});
