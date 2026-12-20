import type { PatternEditorTool, PatternEditorToolContext } from "./index.ts";

/**
 * Moves the selected crosses: drag inside the selection, release to place them (replacing whatever is there).
 * Each move is one undo step.
 */
export class MoveTool implements PatternEditorTool {
  readonly name = "move";

  private dragging = false;
  private offset = { dx: 0, dy: 0 };

  main(context: PatternEditorToolContext) {
    const { event, start, end } = context;
    if (event.type === "pointerdown") {
      const mask = context.ui.selection.get();
      this.dragging = mask?.has(Math.floor(start.x), Math.floor(start.y)) ?? false;
      this.offset = { dx: 0, dy: 0 };
    }
    if (!this.dragging) return;

    const dx = Math.round(end.x - start.x);
    const dy = Math.round(end.y - start.y);
    if (dx === this.offset.dx && dy === this.offset.dy) return;
    this.offset = { dx, dy };
    context.ui.selection.previewMove(dx || dy ? this.offset : undefined);
  }

  async release(context: PatternEditorToolContext) {
    if (!this.dragging) return;
    this.dragging = false;
    context.ui.selection.previewMove(undefined);
    const { dx, dy } = this.offset;
    this.offset = { dx: 0, dy: 0 };
    if (dx || dy) await context.ui.selection.move(dx, dy);
  }
}
