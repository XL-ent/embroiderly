import { describe, expect, test, vi } from "vitest";

import { Pattern, ReferenceImageSettings } from "~/lib/pattern/";

import { CursorTool } from "./cursor.tool.ts";

import type { PatternEditorToolContext } from "./index.ts";

// The real Pixi module needs a browser environment.
vi.mock("~/lib/pixi/", () => ({ ReferenceImageView: vi.fn() }));

function createContext(pattern: Pattern) {
  const updateReferenceImageSettings = vi.fn();
  const context = {
    pattern,
    event: { path: [] },
    api: { updateReferenceImageSettings },
    ui: {
      referenceImage: {
        blur: vi.fn(),
        getSettings: () => new ReferenceImageSettings({ x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1 }),
      },
    },
  } as unknown as PatternEditorToolContext;
  return { context, updateReferenceImageSettings };
}

describe("CursorTool", () => {
  test("doesn't update the reference image settings when the pattern has no reference image", async () => {
    const { context, updateReferenceImageSettings } = createContext(new Pattern());

    await new CursorTool().release(context);

    expect(updateReferenceImageSettings).not.toHaveBeenCalled();
  });
});
