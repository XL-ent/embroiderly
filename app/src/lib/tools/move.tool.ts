import type { PatternEditorTool, PatternEditorToolContext } from "./index.ts";

/**
 * Moves the selected crosses: drag inside the selection.
 * The crosses float over the pattern until the selection is dropped (see `FloatingFragment`).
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
    const { dx, dy } = this.offset;
    this.offset = { dx: 0, dy: 0 };
    // Clear the preview only after the move, so the fragment doesn't jump back for a moment.
    if (dx || dy) await context.ui.selection.move(dx, dy);
    context.ui.selection.previewMove(undefined);
  }
}
