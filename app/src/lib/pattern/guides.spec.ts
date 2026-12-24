import { describe, expect, test } from "vitest";

import { Guides, snapGuide } from "./guides.ts";

describe("snapGuide", () => {
  test.each([
    { position: 4.9, cellSize: 30, expected: 5 },
    { position: 4.45, cellSize: 30, expected: 4.5 },
    // Cells are too small to aim at the middle.
    { position: 4.45, cellSize: 5, expected: 4 },
    { position: -0.6, cellSize: 30, expected: 0 },
    { position: 10.8, cellSize: 30, expected: 10 },
    { position: -1.5, cellSize: 30, expected: undefined },
    { position: 11.5, cellSize: 30, expected: undefined },
  ])("snaps $position at $cellSize px to $expected", ({ position, cellSize, expected }) => {
    expect(snapGuide(position, 10, cellSize)).toBe(expected);
  });
});

describe("Guides", () => {
  const guides = new Guides({ vertical: [3, 5], horizontal: [7] });

  test("finds the closest guide", () => {
    expect(guides.find("vertical", 4.2, 2)).toBe(5);
    expect(guides.find("vertical", 4.2, 0.5)).toBeUndefined();
    expect(guides.find("horizontal", 5, 0.5)).toBeUndefined();
  });

  test("adds, moves and removes guides", () => {
    expect(guides.move("vertical", undefined, 4)).toEqual(new Guides({ vertical: [3, 4, 5], horizontal: [7] }));
    expect(guides.move("horizontal", 7, 2.5)).toEqual(new Guides({ vertical: [3, 5], horizontal: [2.5] }));
    expect(guides.move("vertical", 3, undefined)).toEqual(new Guides({ vertical: [5], horizontal: [7] }));
    // Two guides at the same place become one.
    expect(guides.move("vertical", 3, 5)).toEqual(new Guides({ vertical: [5], horizontal: [7] }));
  });

  test("survives serialization", () => {
    const halves = new Guides({ vertical: [0.5, 12], horizontal: [] });
    expect(Guides.deserialize(Guides.serialize(halves))).toEqual(halves);
  });
});
