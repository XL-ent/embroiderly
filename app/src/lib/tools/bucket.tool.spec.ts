import { describe, expect, test, vi } from "vitest";

import { BucketTool } from "./bucket.tool.ts";

import type { PatternEditorToolContext } from "./index.ts";

describe("BucketTool", () => {
  test("recolors once per click; Ctrl means the whole color", async () => {
    const recolorAt = vi.fn();
    const tool = new BucketTool();
    const press = (type: string, x: number, y: number, mod1 = false) =>
      tool.main({
        event: { type },
        end: { x, y },
        modifiers: { mod1, mod2: false, mod3: false },
        api: { recolorAt },
      } as unknown as PatternEditorToolContext);

    await press("pointerdown", 2.7, 1.2);
    await press("pointermove", 3.5, 1.2);
    expect(recolorAt.mock.calls).toEqual([[2, 1, false]]);

    await press("pointerdown", 0.1, 0.9, true);
    expect(recolorAt).toHaveBeenLastCalledWith(0, 0, true);
  });
});
