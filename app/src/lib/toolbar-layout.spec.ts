import { describe, expect, test } from "vitest";

import {
  DEFAULT_TOOLBAR_LAYOUT,
  moveToolbarGroup,
  moveToolbarItem,
  newCustomGroupId,
  normalizeToolbarItems,
  normalizeToolbarLayout,
  placeToolbarGroup,
  toolbarGaps,
} from "./toolbar-layout.ts";

const layout = () => normalizeToolbarLayout();

describe("normalizeToolbarLayout", () => {
  test("is the default layout if nothing is stored", () => {
    expect(layout()).toEqual(DEFAULT_TOOLBAR_LAYOUT);
  });

  test("drops unknown and repeated groups and empty lanes, and adds missing groups", () => {
    const stored = { bottom: [["file", "unknown", "file"], []], left: [["tools", "stitches"], ["selection"]] };
    expect(normalizeToolbarLayout(stored)).toEqual({
      top: [["quick-access"]],
      left: [
        ["tools", "stitches"],
        ["selection", "pattern", "window"],
      ],
      right: [],
      bottom: [["file"]],
    });
  });
});

describe("groups of the user", () => {
  test("keep their place, and aren't lost if they have none", () => {
    const stored = { ...layout(), right: [["custom-1", "custom-3"]] };
    const { right, top } = normalizeToolbarLayout(stored, ["custom-1", "custom-2"]);
    expect(right).toEqual([["custom-1"]]);
    expect(top).toEqual([["quick-access"], ["custom-2"]]);
  });

  test("get the first free ID", () => {
    expect(newCustomGroupId({ tools: [], "custom-1": ["a"], "custom-3": ["b"] })).toBe("custom-2");
  });
});

describe("normalizeToolbarItems", () => {
  const defaults = { tools: ["a", "b", "c"], file: ["d", "e"] };

  test("is the default order if nothing is stored", () => {
    expect(normalizeToolbarItems({}, defaults)).toEqual(defaults);
  });

  test("drops unknown and repeated buttons and empty groups of the user, and keeps empty built-in groups", () => {
    const stored = {
      tools: [],
      file: ["b", "x", "d", "b"],
      "custom-1": ["x"],
      "custom-2": ["e", "a", "c"],
      old: ["c"],
    };
    expect(normalizeToolbarItems(stored, defaults)).toEqual({
      tools: [],
      file: ["b", "d"],
      "custom-2": ["e", "a", "c"],
    });
  });

  test("adds missing buttons after the previous ones of their default groups", () => {
    expect(normalizeToolbarItems({ tools: ["c", "a"], file: ["e"] }, defaults)).toEqual({
      tools: ["c", "a", "b"],
      file: ["d", "e"],
    });
  });
});

describe("moveToolbarItem", () => {
  const items = { tools: ["a", "b", "c"], file: ["d", "e"] };

  test("reorders buttons and moves them between groups", () => {
    expect(moveToolbarItem(items, "c", "tools", "a").tools).toEqual(["c", "a", "b"]);
    expect(moveToolbarItem(items, "a", "file", "e")).toEqual({ tools: ["b", "c"], file: ["d", "a", "e"] });
    expect(moveToolbarItem(items, "a", "custom-1")).toEqual({ tools: ["b", "c"], file: ["d", "e"], "custom-1": ["a"] });
  });
});

describe("placeToolbarGroup", () => {
  const others = [
    { id: "a", start: 0, size: 4 },
    { id: "b", start: 10, size: 4 },
  ];
  const starts = (start: number, laneSize = 30) =>
    placeToolbarGroup(others, { id: "x", start, size: 3 }, laneSize).map((group) => [group.id, group.start]);

  test("leaves the group where it was dropped", () => {
    const placed = placeToolbarGroup(others, { id: "x", start: 20, size: 3 }, 30);
    expect(toolbarGaps(placed)).toEqual({ a: 0, b: 5.75, x: 5.75 });
  });

  test("doesn't move other groups if there is enough space", () => {
    expect(starts(5.5)).toEqual([
      ["a", 0],
      ["x", 5.5],
      ["b", 10],
    ]);
  });

  test("snaps the group to the previous one", () => {
    expect(starts(4.5)).toEqual([
      ["a", 0],
      ["x", 4.25],
      ["b", 10],
    ]);
  });

  test("pushes the next groups if there isn't enough space", () => {
    expect(starts(8.5)).toEqual([
      ["a", 0],
      ["x", 8.5],
      ["b", 11.75],
    ]);
    expect(starts(-5)).toEqual([
      ["x", 0],
      ["a", 3.25],
      ["b", 10],
    ]);
  });

  test("keeps the group inside the lane", () => {
    expect(starts(100)).toEqual([
      ["a", 0],
      ["b", 10],
      ["x", 27],
    ]);
  });
});

describe("moveToolbarGroup", () => {
  test("reorders groups within a lane", () => {
    const { left } = moveToolbarGroup(layout(), "file", { dock: "left", lane: 0, index: 0 });
    expect(left[0]).toEqual(["file", "stitches", "tools"]);
  });

  test("moves a group to another lane", () => {
    const { left } = moveToolbarGroup(layout(), "tools", { dock: "left", lane: 1, index: 1 });
    expect(left).toEqual([
      ["stitches", "file"],
      ["pattern", "tools", "selection", "window"],
    ]);
  });

  test("makes a new lane in another dock", () => {
    const { left, bottom } = moveToolbarGroup(layout(), "file", { dock: "bottom", lane: 0, index: 0 });
    expect(left[0]).toEqual(["stitches", "tools"]);
    expect(bottom).toEqual([["file"]]);
  });

  test("drops the lane which has become empty without shifting the target", () => {
    const start = { top: [], left: [["file"], ["tools"]], right: [], bottom: [] };
    const { left } = moveToolbarGroup(start, "file", { dock: "left", lane: 1, index: 1 });
    expect(left).toEqual([["tools", "file"]]);
  });

  test("doesn't change the given layout", () => {
    const start = layout();
    moveToolbarGroup(start, "file", { dock: "top", lane: 0, index: 0 });
    expect(start).toEqual(DEFAULT_TOOLBAR_LAYOUT);
  });
});
