import type { PatternEditorTool, PatternEditorToolContext } from "./index.ts";

/**
 * The bucket tool fills cells with full crosses of the selected palette color.
 *
 * A click recolors the connected crosses of the clicked color (with `Ctrl`, all crosses of that color).
 * A click on a cross inside the selection recolors all selected crosses, a click on an empty cell there fills the whole selection.
 * Outside the selection, a click on an empty cell fills the empty area around it, up to the crosses of the layer (with `Ctrl`, all empty cells).
 */
export class BucketTool implements PatternEditorTool {
  readonly name = "bucket";

  async main({ event, end, modifiers, api }: PatternEditorToolContext) {
    // One click is one fill: dragging must not recolor everything on its way.
    if (event.type !== "pointerdown") return;
    await api.recolorAt(Math.floor(end.x), Math.floor(end.y), modifiers.mod1);
  }
}
