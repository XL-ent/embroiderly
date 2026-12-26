import { describe, expect, test } from "vitest";

import { rotateMask, SelectionCombineMode, SelectionMask, shiftMask } from "./mask.ts";

function cells(mask: SelectionMask) {
  const rows: string[] = [];
  for (let y = 0; y < mask.height; y++) {
    let row = "";
    for (let x = 0; x < mask.width; x++) row += mask.has(x, y) ? "#" : ".";
    rows.push(row);
  }
  return rows;
}

describe("SelectionMask", () => {
  test("rect selects the cells between two corners in any order and clamps to the pattern", () => {
    expect(cells(SelectionMask.rect(4, 3, 2, 1, 1, 0))).toEqual([".##.", ".##.", "...."]);
    expect(cells(SelectionMask.rect(3, 2, -5, -5, 10, 0))).toEqual(["###", "..."]);
  });

  test("polygon selects the cells whose centers are inside", () => {
    // A triangle over the top-left half of a 4x4 pattern.
    const mask = SelectionMask.polygon(4, 4, [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 0, y: 4 },
    ]);
    expect(cells(mask)).toEqual(["###.", "##..", "#...", "...."]);
  });

  test("polygon with less than 3 points selects nothing", () => {
    expect(SelectionMask.polygon(3, 3, [{ x: 0, y: 0 }]).isEmpty).toBe(true);
  });

  test("grow and shrink move the border by one cell", () => {
    const mask = SelectionMask.rect(5, 4, 0, 1, 1, 2);
    const grown = mask.grow();
    expect(cells(grown)).toEqual(["##...", "###..", "###..", "##..."]);
    // The edge of the pattern isn't a border.
    expect(cells(mask.shrink())).toEqual([".....", ".....", ".....", "....."]);
    expect(cells(SelectionMask.rect(5, 4, 0, 0, 2, 3).shrink())).toEqual(["##...", "##...", "##...", "##..."]);
    expect(cells(grown.shrink())).toEqual(["#....", "##...", "##...", "#...."]);
  });

  test("rows describe the same shape", () => {
    const mask = SelectionMask.rect(4, 3, 0, 0, 3, 2).combine(
      SelectionMask.rect(4, 3, 1, 1, 1, 1),
      SelectionCombineMode.Subtract,
    );
    expect(mask.rows()).toHaveLength(4);
    expect(SelectionMask.polygons(4, 3, mask.rows())).toEqual(mask);
  });

  test("invert, combine and bounds", () => {
    const a = SelectionMask.rect(3, 1, 0, 0, 1, 0);
    const b = SelectionMask.rect(3, 1, 1, 0, 2, 0);
    expect(cells(a.invert())).toEqual(["..#"]);
    expect(cells(a.combine(b, SelectionCombineMode.Add))).toEqual(["###"]);
    expect(cells(a.combine(b, SelectionCombineMode.Subtract))).toEqual(["#.."]);
    expect(a.combine(b, SelectionCombineMode.Replace)).toBe(b);
    expect(b.bounds).toEqual({ minX: 1, minY: 0, maxX: 2, maxY: 0 });
    expect(new SelectionMask(2, 2).bounds).toBeUndefined();
  });

  test("flip mirrors the selection within its bounds", () => {
    const mask = SelectionMask.rect(4, 3, 1, 0, 3, 0)
      .combine(SelectionMask.rect(4, 3, 1, 1, 2, 1), SelectionCombineMode.Add)
      .combine(SelectionMask.rect(4, 3, 1, 2, 1, 2), SelectionCombineMode.Add);
    expect(cells(mask)).toEqual([".###", ".##.", ".#.."]);
    expect(cells(mask.flip("horizontal"))).toEqual([".###", "..##", "...#"]);
    expect(cells(mask.flip("vertical"))).toEqual([".#..", ".##.", ".###"]);
  });

  test("outline has a segment for every side between selected and not selected cells", () => {
    expect(SelectionMask.rect(3, 3, 0, 0, 0, 0).outline()).toHaveLength(4);
    // A 2x2 square has 8 unit sides on its border.
    expect(SelectionMask.rect(3, 3, 0, 0, 1, 1).outline()).toHaveLength(8);
  });

  test("shift and rotate", () => {
    const mask = SelectionMask.rect(4, 4, 0, 0, 1, 0);
    expect(cells(shiftMask(mask, 3, 3))).toEqual(["....", "....", "....", "...#"]);
    // A 2x1 bar at the top-left turns into a 1x2 bar, kept inside the pattern.
    expect(cells(rotateMask(mask))).toEqual(["#...", "#...", "....", "...."]);
  });
});
