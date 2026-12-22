import { describe, expect, test } from "vitest";

import { FullStitch, FullStitchKind, Layer, LineStitch, LineStitchKind } from "~/lib/pattern/";

import { SelectionMask } from "./mask.ts";
import {
  copySelection,
  deleteSelection,
  fillSelection,
  flipSelection,
  magicWandMask,
  moveSelection,
  fitFragment,
  flipFragment,
  placeFragment,
  recolorSelection,
  rotateFragment,
  rotateSelection,
} from "./operations.ts";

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

  test("recolor changes only the existing full crosses of other colors", () => {
    // The selected cell (1,1) is empty and stays empty; the petite stitch keeps its color.
    const { remove, add } = recolorSelection(layer, firstTwoColumns, 2);
    expect(remove).toEqual([]);
    expect(describeStitches(add)).toEqual(["0,0:2", "0,1:2"]);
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

  test("move shifts the crosses and drops the ones moved outside", () => {
    const { remove, add } = moveSelection(layer, firstTwoColumns, 1, 1);
    expect(describeStitches(remove)).toEqual(["0,0:1", "0,1:1", "1,0:2"]);
    // (0,1) moves to (1,2), outside the 3x2 pattern.
    expect(describeStitches(add)).toEqual(["1,1:1", "2,1:2"]);
  });

  test("rotate turns the crosses by 90° clockwise around the selection center", () => {
    // A 3x1 row in a 3x3 pattern becomes a 1x3 column in the middle.
    const rowLayer = createLayer([full(0, 1, 1), full(1, 1, 2), full(2, 1, 3)]);
    const row = SelectionMask.rect(3, 3, 0, 1, 2, 1);
    const { add } = rotateSelection(rowLayer, row);
    expect(describeStitches(add)).toEqual(["1,0:1", "1,1:2", "1,2:3"]);
  });

  test("copy and place keep the fragment's place and remap colors", () => {
    const fragment = copySelection(layer, SelectionMask.rect(3, 2, 1, 0, 2, 0))!;
    expect(fragment.origin).toEqual({ x: 1, y: 0 });
    expect(fragment.stitches).toEqual([
      { x: 0, y: 0, palindex: 2 },
      { x: 1, y: 0, palindex: 3 },
    ]);

    // A narrower pattern: the fragment's right column is outside; color 3 is unknown there and skipped.
    const { add, mask } = placeFragment(fragment, 2, 2, (palindex) => (palindex === 2 ? 7 : undefined));
    expect(describeStitches(add)).toEqual(["1,0:7"]);
    expect([...mask.cells]).toEqual([0, 1, 0, 0]);
    // Fitting shifts it left so it fits.
    expect(fitFragment(fragment, 1, 0, 2, 2)).toEqual({ x: 0, y: 0 });
  });

  test("flip and rotate a fragment", () => {
    const fragment = copySelection(layer, SelectionMask.rect(3, 2, 0, 0, 2, 0))!;
    expect(flipFragment(fragment, "horizontal").stitches.map((s) => `${s.x}:${s.palindex}`)).toEqual([
      "2:1",
      "1:2",
      "0:3",
    ]);
    const rotated = rotateFragment(fragment);
    expect([rotated.width, rotated.height, rotated.origin.x, rotated.origin.y]).toEqual([1, 3, 1, -1]);
    expect(rotated.stitches.map((s) => `${s.x},${s.y}:${s.palindex}`)).toEqual(["0,0:1", "0,1:2", "0,2:3"]);
  });
});
