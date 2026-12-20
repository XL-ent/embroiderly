import { describe, expect, test, vi } from "vitest";

import { Fabric, Pattern } from "~/lib/pattern/";
import { SelectionMask } from "~/lib/selection/";

import { SelectionShape, SelectionTool } from "./selection.tool.ts";

import type { PatternEditorToolContext } from "./index.ts";

function createPattern() {
  const pattern = new Pattern();
  pattern.fabric = new Fabric({ ...new Fabric(), width: 4, height: 3 });
  return pattern;
}

function createSession(pattern: Pattern) {
  let selection: SelectionMask | undefined;
  const preview = vi.fn();
  const context = (type: string, start: { x: number; y: number }, end: { x: number; y: number }, mods = {}) =>
    ({
      pattern,
      layerIndex: 0,
      event: { type },
      modifiers: { mod1: false, mod2: false, mod3: false, ...mods },
      start,
      end,
      ui: {
        selection: {
          get: () => selection,
          set: (mask: SelectionMask | undefined) => (selection = mask),
          preview,
          selected: vi.fn(),
        },
      },
    }) as unknown as PatternEditorToolContext;
  return { context, preview, get: () => selection };
}

const rows = (mask: SelectionMask | undefined) => {
  if (!mask) return undefined;
  const result: string[] = [];
  for (let y = 0; y < mask.height; y++) {
    let row = "";
    for (let x = 0; x < mask.width; x++) row += mask.has(x, y) ? "#" : ".";
    result.push(row);
  }
  return result;
};

describe("SelectionTool", () => {
  test("rectangle: drag selects, Shift adds, Alt subtracts, a click drops the selection", () => {
    const session = createSession(createPattern());
    const tool = new SelectionTool(SelectionShape.Rectangle);

    const drag = (from: { x: number; y: number }, to: { x: number; y: number }, mods = {}, anti = false) => {
      const action = (c: PatternEditorToolContext) => (anti ? tool.anti(c) : tool.main(c));
      action(session.context("pointerdown", from, from, mods));
      action(session.context("pointermove", from, to, mods));
      tool.release(session.context("pointerup", from, to, mods));
    };

    drag({ x: 0.2, y: 0.2 }, { x: 1.5, y: 1.5 });
    expect(rows(session.get())).toEqual(["##..", "##..", "...."]);

    drag({ x: 3.5, y: 2.5 }, { x: 2.1, y: 2.9 }, { mod2: true });
    expect(rows(session.get())).toEqual(["##..", "##..", "..##"]);

    drag({ x: 0.5, y: 0.5 }, { x: 3.5, y: 0.5 }, { mod3: true }, true);
    expect(rows(session.get())).toEqual(["....", "##..", "..##"]);
    expect(session.preview).toHaveBeenLastCalledWith(undefined);

    drag({ x: 1.5, y: 1.5 }, { x: 1.6, y: 1.6 });
    expect(session.get()).toBeUndefined();
  });

  test("magic wand selects on press", () => {
    const pattern = createPattern();
    const session = createSession(pattern);
    const tool = new SelectionTool(SelectionShape.MagicWand);

    tool.main(session.context("pointerdown", { x: 1.5, y: 1.5 }, { x: 1.5, y: 1.5 }));
    tool.release(session.context("pointerup", { x: 1.5, y: 1.5 }, { x: 1.5, y: 1.5 }));
    // An empty pattern: all empty cells are connected.
    expect(session.get()?.size).toBe(12);
  });
});
