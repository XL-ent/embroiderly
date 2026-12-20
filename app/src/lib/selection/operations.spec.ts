import { describe, expect, test } from "vitest";

import { FullStitch, FullStitchKind, Layer, LineStitch, LineStitchKind } from "~/lib/pattern/";

import { SelectionMask } from "./mask.ts";
import { deleteSelection, fillSelection, flipSelection, magicWandMask } from "./operations.ts";

const full = (x: number, y: number, palindex: number) => new FullStitch({ x, y, palindex, kind: FullStitchKind.Full });

function createLayer(stitches: FullStitch[]) {
  const layer = new Layer(0);
  layer.fullstitches = stitches;
  // A petite and a back stitch inside the selection must stay untouched.
  layer.fullstitches.push(new FullStitch({ x: 0.5, y: 0.5, palindex: 9, kind: FullStitchKind.Petite }));
  layer.linestitches.push(new LineStitch({ x: [0, 1], y: [0, 1], palindex: 9, kind: LineStitchKind.Back }));
  return layer;
}

const describeStitches = (stitches: FullStitch[]) => stitches.map((s) => `${s.x},${s.y}:${s.palindex}`).sort();

describe("selection operations", () => {
  const layer = createLayer([full(0, 0, 1), full(1, 0, 2), full(2, 0, 3), full(0, 1, 1)]);
  const firstTwoColumns = SelectionMask.rect(3, 2, 0, 0, 1, 1);

  test("delete removes only the full crosses in the selection", () => {
    const { remove, add } = deleteSelection(layer, firstTwoColumns);
    expect(describeStitches(remove)).toEqual(["0,0:1", "0,1:1", "1,0:2"]);
    expect(add).toEqual([]);
  });

  test("flip mirrors the full crosses within the selection bounds", () => {
    const { remove, add } = flipSelection(layer, firstTwoColumns, "horizontal");
    expect(describeStitches(remove)).toEqual(["0,0:1", "0,1:1", "1,0:2"]);
    expect(describeStitches(add)).toEqual(["0,0:2", "1,0:1", "1,1:1"]);

    const vertical = flipSelection(layer, firstTwoColumns, "vertical");
    expect(describeStitches(vertical.add)).toEqual(["0,0:1", "0,1:1", "1,1:2"]);
  });

  test("fill adds crosses to every selected cell except the ones of the same color", () => {
    const { remove, add } = fillSelection(layer, firstTwoColumns, 1);
    expect(remove).toEqual([]);
    expect(describeStitches(add)).toEqual(["1,0:1", "1,1:1"]);
  });

  test("magic wand selects the connected cells of the clicked color", () => {
    const wandLayer = createLayer([full(0, 0, 1), full(1, 0, 1), full(2, 0, 2), full(3, 0, 1), full(0, 1, 1)]);
    const contiguous = magicWandMask([wandLayer], 4, 2, 0, 0, true);
    expect([...contiguous.cells]).toEqual([1, 1, 0, 0, 1, 0, 0, 0]);

    const global = magicWandMask([wandLayer], 4, 2, 0, 0, false);
    expect([...global.cells]).toEqual([1, 1, 0, 1, 1, 0, 0, 0]);

    // An empty cell selects the connected empty cells.
    const empty = magicWandMask([wandLayer], 4, 2, 3, 1, true);
    expect([...empty.cells]).toEqual([0, 0, 0, 0, 0, 1, 1, 1]);
  });
});
