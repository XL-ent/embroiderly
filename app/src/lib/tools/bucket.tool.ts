import type { PatternEditorTool, PatternEditorToolContext } from "./index.ts";

/**
 * The bucket tool changes the color of full crosses to the selected palette color.
 *
 * A click recolors the connected crosses of the clicked color (with `Ctrl`, all crosses of that color).
 * A click on a cross inside the selection recolors all selected crosses, a click on an empty cell there fills the whole selection.
 * Outside the selection, empty cells are never filled.
 */
export class BucketTool implements PatternEditorTool {
  readonly name = "bucket";

  async main({ event, end, modifiers, api }: PatternEditorToolContext) {
    // One click is one fill: dragging must not recolor everything on its way.
    if (event.type !== "pointerdown") return;
    await api.recolorAt(Math.floor(end.x), Math.floor(end.y), modifiers.mod1);
  }
}
