import { describe, expect, test } from "vitest";

import { calculateFlossUsage, findUnusedPalindexes } from "./floss-usage.ts";
import {
  FullStitch,
  FullStitchKind,
  LineStitch,
  LineStitchKind,
  NodeStitch,
  NodeStitchKind,
  PartStitch,
  PartStitchDirection,
  PartStitchKind,
} from "./stitches.ts";

const full = (palindex: number, kind = FullStitchKind.Full) => new FullStitch({ x: 0, y: 0, palindex, kind });
const part = (palindex: number, kind: PartStitchKind) =>
  new PartStitch({ x: 0, y: 0, palindex, kind, direction: PartStitchDirection.Forward });
const line = (palindex: number, kind: LineStitchKind, x: [number, number], y: [number, number]) =>
  new LineStitch({ x, y, palindex, kind });
const node = (palindex: number, kind: NodeStitchKind) => new NodeStitch({ x: 0, y: 0, palindex, kind, rotated: false });

describe("calculateFlossUsage", () => {
  test("counts stitches of each color across layers", () => {
    const layers = [
      {
        fullstitches: [full(0), full(0), full(1, FullStitchKind.Petite)],
        partstitches: [part(1, PartStitchKind.Half), part(0, PartStitchKind.Quarter)],
        linestitches: [],
        nodestitches: [node(1, NodeStitchKind.FrenchKnot), node(1, NodeStitchKind.Bead)],
      },
      {
        fullstitches: [full(0)],
        partstitches: [],
        linestitches: [],
        nodestitches: [],
      },
    ];

    const [first, second, third] = calculateFlossUsage(3, layers, 14);

    expect(first).toMatchObject({ full: 3, half: 0, quarter: 1, petite: 0 });
    expect(second).toMatchObject({ full: 0, half: 1, petite: 1, frenchKnots: 1, beads: 1 });
    expect(third).toMatchObject({ palindex: 2, full: 0, half: 0, quarter: 0, petite: 0, backLength: 0 });
  });

  test("measures line stitches in centimeters for the fabric count", () => {
    const layers = [
      {
        fullstitches: [],
        partstitches: [],
        linestitches: [
          // 10 stitches horizontally on 10-count fabric = 1 inch.
          line(0, LineStitchKind.Back, [0, 10], [0, 0]),
          // A 3-4-5 triangle: 5 stitches = 0.5 inch.
          line(0, LineStitchKind.Straight, [0, 3], [0, 4]),
        ],
        nodestitches: [],
      },
    ];

    const [usage] = calculateFlossUsage(1, layers, 10);

    expect(usage!.backLength).toBeCloseTo(2.54);
    expect(usage!.straightLength).toBeCloseTo(1.27);
  });

  test("ignores stitches that refer to missing palette items", () => {
    const layers = [{ fullstitches: [full(5)], partstitches: [], linestitches: [], nodestitches: [] }];
    expect(calculateFlossUsage(1, layers, 14)[0]!.full).toBe(0);
  });
});

describe("findUnusedPalindexes", () => {
  test("returns colors without stitches in any layer", () => {
    const layers = [
      { fullstitches: [full(0)], partstitches: [], linestitches: [], nodestitches: [] },
      {
        fullstitches: [],
        partstitches: [],
        linestitches: [line(3, LineStitchKind.Back, [0, 1], [0, 0])],
        nodestitches: [node(5, NodeStitchKind.Bead)],
      },
    ];

    expect(findUnusedPalindexes(6, layers)).toEqual([1, 2, 4]);
  });

  test("returns nothing when every color is used", () => {
    const layers = [{ fullstitches: [full(0), full(1)], partstitches: [], linestitches: [], nodestitches: [] }];
    expect(findUnusedPalindexes(2, layers)).toEqual([]);
  });
});
