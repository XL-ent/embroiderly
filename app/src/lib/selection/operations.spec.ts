import { describe, expect, test } from "vitest";

import {
  FullStitch,
  FullStitchKind,
  Layer,
  LineStitch,
  LineStitchKind,
  NodeStitch,
  NodeStitchKind,
  PaletteItem,
  PartStitch,
  PartStitchDirection,
  PartStitchKind,
} from "~/lib/pattern/";

import { SelectionMask } from "./mask.ts";
import {
  copySelection,
  deleteSelection,
  fillSelection,
  flipSelection,
  isStitchSelected,
  emptyCellsMask,
  magicWandMask,
  moveSelection,
  fitFragment,
  flipFragment,
  placeFragment,
  recolorSelection,
  rotateFragment,
  rotateSelection,
  similarColorMask,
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

  test("the empty area ends at crosses of any kind", () => {
    // A wall of a full cross, a petite and a half stitch between the left and the right column.
    const layer = new Layer(0);
    layer.fullstitches = [full(1, 0, 1), new FullStitch({ x: 1.5, y: 1.5, palindex: 1, kind: FullStitchKind.Petite })];
    layer.partstitches = [
      new PartStitch({ x: 1, y: 2, palindex: 1, kind: PartStitchKind.Half, direction: PartStitchDirection.Forward }),
    ];
    const select = (x: number, y: number, contiguous: boolean) => [
      ...emptyCellsMask(layer, 3, 3, x, y, contiguous).cells,
    ];

    expect(select(0, 1, true)).toEqual([1, 0, 0, 1, 0, 0, 1, 0, 0]);
    expect(select(0, 1, false)).toEqual([1, 0, 1, 1, 0, 1, 1, 0, 1]);
    expect(select(1, 1, true)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  test("magic wand with a tolerance selects similar colors", () => {
    const palette = ["FF0000", "E01010", "0000FF"].map(
      (color, i) => new PaletteItem(i, { brand: "", number: "", name: "", color, blends: null, symbol: null }),
    );
    // Reds, a blue one, a red one behind it and an empty cell.
    const wandLayer = new Layer(0);
    wandLayer.fullstitches = [0, 1, 2, 0].map((palindex, x) => full(x, 0, palindex));
    const select = (x: number, tolerance: number, contiguous?: boolean) => [
      ...similarColorMask([wandLayer], palette, 5, 1, x, 0, tolerance, contiguous).cells,
    ];

    expect(select(0, 0)).toEqual([1, 0, 0, 0, 0]);
    expect(select(0, 0.4)).toEqual([1, 1, 0, 0, 0]);
    expect(select(0, 0.4, false)).toEqual([1, 1, 0, 1, 0]);
    expect(select(4, 0.4)).toEqual([0, 0, 0, 0, 0]);
    expect(select(5, 0.4)).toEqual([0, 0, 0, 0, 0]);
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

describe("isStitchSelected", () => {
  // Cells 2..3 of the first two rows.
  const mask = SelectionMask.rect(6, 4, 2, 0, 3, 1);

  test("crosses and their parts belong to one cell", () => {
    const petite = (x: number) => new FullStitch({ x, y: 1.5, palindex: 0, kind: FullStitchKind.Petite });
    expect([1.5, 2, 3.5, 4].map((x) => isStitchSelected(mask, petite(x)))).toEqual([false, true, true, false]);
  });

  test("knots and beads may be on the outline", () => {
    const bead = (x: number) => new NodeStitch({ x, y: 2, palindex: 0, kind: NodeStitchKind.Bead, rotated: false });
    expect([1.5, 2, 3.5, 4, 4.5].map((x) => isStitchSelected(mask, bead(x)))).toEqual([false, true, true, true, false]);
  });

  test("lines may go along the outline, but not leave the selection", () => {
    const line = (x: [number, number], y: [number, number], selection = mask) =>
      isStitchSelected(selection, new LineStitch({ x, y, palindex: 0, kind: LineStitchKind.Straight }));
    expect(line([2, 4], [2, 2])).toBe(true);
    expect(line([2, 4], [0, 2])).toBe(true);
    expect(line([3, 5], [1, 1])).toBe(false);
    expect(line([4, 5], [2, 2])).toBe(false);
    // Two separate areas.
    const ends = new SelectionMask(6, 1);
    ends.cells[0] = ends.cells[5] = 1;
    expect(line([0, 6], [0, 0], ends)).toBe(false);
  });
});
