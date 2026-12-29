import { describe, expect, test } from "vitest";

import { DEFAULT_TOOLBAR_LAYOUT, moveToolbarGroup, normalizeToolbarLayout } from "./toolbar-layout.ts";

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
