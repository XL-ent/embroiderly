import { Point } from "pixi.js";
import { describe, expect, test, vi } from "vitest";

import { FullStitchKind, LineStitchKind, PartStitchKind } from "~/lib/pattern/";
import type { StitchKind } from "~/lib/pattern/";

import { StitchTool } from "./stitch.tool.ts";

import type { PatternEditorToolContext } from "./index.ts";

vi.mock("~/lib/pixi/", () => ({ StitchGraphics: Date }));

function setup(kind: StitchKind) {
  const calls: string[] = [];
  const call = (name: string) =>
    vi.fn(() => {
      calls.push(name);
      return Promise.resolve();
    });
  const api = { startTransaction: call("start"), addStitch: call("add"), endTransaction: call("end") };
  const context = (x: number, type = "pointermove") =>
    ({
      pattern: { fabric: { width: 10, height: 10 } },
      start: new Point(1, 1),
      end: new Point(x, 1),
      event: { type },
      modifiers: { mod1: false, mod2: false },
      api,
      ui: { hint: { clear: vi.fn() } },
    }) as unknown as PatternEditorToolContext;
  return { tool: new StitchTool(kind), context, calls };
}

describe("StitchTool", () => {
  test.each([FullStitchKind.Full, FullStitchKind.Petite, PartStitchKind.Half, PartStitchKind.Quarter])(
    "a stroke of %s stitches is one group in the history",
    async (kind) => {
      const { tool, context, calls } = setup(kind);
      await tool.main(context(1.2));
      await tool.main(context(2.2));
      await tool.release(context(2.2, "pointerup"));
      await tool.main(context(5.2));
      await tool.release(context(5.2, "pointerup"));
      expect(calls).toEqual(["start", "add", "add", "end", "start", "add", "end"]);
    },
  );

  test("a quick click closes the group only after its stitch is added", async () => {
    const { tool, context, calls } = setup(FullStitchKind.Full);
    await Promise.all([tool.main(context(1.2)), tool.release(context(1.2, "pointerup"))]);
    await Promise.all([tool.main(context(2.2)), tool.release(context(2.2, "pointerup"))]);
    expect(calls).toEqual(["start", "add", "end", "start", "add", "end"]);
  });

  test("straight stitches aren't grouped", async () => {
    const { tool, context, calls } = setup(LineStitchKind.Straight);
    await tool.release(context(3, "pointerup"));
    expect(calls).toEqual(["add"]);
  });
});
