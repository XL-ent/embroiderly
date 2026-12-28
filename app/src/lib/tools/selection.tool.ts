import { FullStitchKind } from "~/lib/pattern/";
import { magicWandMask, similarColorMask, SelectionCombineMode, SelectionMask } from "~/lib/selection/";

import type { PatternEditorTool, PatternEditorToolContext } from "./index.ts";

export enum SelectionShape {
  /** A rectangle dragged from corner to corner. */
  Rectangle = "rectangle",
  /** A freehand outline. */
  Lasso = "lasso",
  /** The cells of the clicked color (`Ctrl` selects the color in the whole pattern, not only the connected cells). */
  MagicWand = "magic-wand",
}

/** How far (in screen pixels) the pointer must go to count as dragging, so an unsteady click is still a click. */
const DRAG_THRESHOLD = 5;

/**
 * Selects pattern cells.
 *
 * A new selection replaces the current one; with `Shift` it's added to it, with `Alt` it's subtracted from it.
 * A click without dragging (rectangle, lasso) drops the selection.
 * So does a click of the magic wand outside the selection where there are no crosses.
 */
export class SelectionTool implements PatternEditorTool {
  readonly name: string;
  readonly shape: SelectionShape;

  private mode = SelectionCombineMode.Replace;
  private points: { x: number; y: number }[] = [];
  private active = false;
  /** Where the pointer was pressed, in screen pixels. */
  private pressedAt = { x: 0, y: 0 };
  private dragged = false;

  constructor(shape: SelectionShape) {
    this.shape = shape;
    this.name = `selection-${shape}`;
  }

  main(context: PatternEditorToolContext) {
    this.handle(context, context.modifiers.mod2 ? SelectionCombineMode.Add : SelectionCombineMode.Replace);
  }

  anti(context: PatternEditorToolContext) {
    // `Alt` + the left button. The right button erases with any tool (handled by the workspace).
    this.handle(context, SelectionCombineMode.Subtract);
  }

  release(context: PatternEditorToolContext) {
    if (!this.active) return;
    this.active = false;
    context.ui.selection.preview(undefined);

    const { width, height } = context.pattern.fabric;
    let mask: SelectionMask | undefined;
    if (!this.dragged) {
      mask = undefined;
    } else if (this.shape === SelectionShape.Rectangle) {
      const start = cellAt(context.start);
      const end = cellAt(context.end);
      // A click without dragging over cells.
      if (start.x === end.x && start.y === end.y && this.points.length < 2) mask = undefined;
      else mask = SelectionMask.rect(width, height, start.x, start.y, end.x, end.y);
    } else if (this.shape === SelectionShape.Lasso) {
      mask = this.points.length >= 3 ? SelectionMask.polygon(width, height, this.points) : undefined;
    }
    this.points = [];

    if (this.shape === SelectionShape.MagicWand) return;
    this.commit(context, mask);
  }

  private handle(context: PatternEditorToolContext, mode: SelectionCombineMode) {
    const { event, pattern } = context;
    if (event.type === "pointerdown" || !this.active) {
      this.active = true;
      this.mode = mode;
      this.points = [];
      this.pressedAt = { x: event.global.x, y: event.global.y };
      this.dragged = false;

      if (this.shape === SelectionShape.MagicWand) {
        const { x, y } = cellAt(context.end);
        const { width, height } = pattern.fabric;
        const layer = pattern.layers.get(context.layerIndex);
        const contiguous = !context.modifiers.mod1;
        const inside = x >= 0 && y >= 0 && x < width && y < height;

        const current = context.ui.selection.get();
        if (current && contiguous && mode === SelectionCombineMode.Replace && !(inside && current.has(x, y))) {
          const hasCross =
            inside && layer?.fullstitches.some((s) => s.kind === FullStitchKind.Full && s.x === x && s.y === y);
          if (!hasCross) return this.commit(context, undefined);
        }

        if (!inside) return;
        const layers = layer ? [layer] : [];
        const { wand } = context.ui.selection;
        const similar = (tolerance: number) =>
          similarColorMask(layers, pattern.palette.items, width, height, x, y, tolerance, contiguous);
        // An empty cell has no color to compare, so it always selects empty cells.
        const hasColor = wand && !similar(0).isEmpty;
        const mask = hasColor ? similar(wand.tolerance) : magicWandMask(layers, width, height, x, y, contiguous);
        this.commit(context, mask);
        if (hasColor)
          wand.used((tolerance) => (current ? current.combine(similar(tolerance), mode) : similar(tolerance)));
        return;
      }
    }

    this.dragged ||= Math.hypot(event.global.x - this.pressedAt.x, event.global.y - this.pressedAt.y) >= DRAG_THRESHOLD;

    if (this.shape === SelectionShape.Rectangle) {
      const start = cellAt(context.start);
      const end = cellAt(context.end);
      if (start.x !== end.x || start.y !== end.y) this.points = [start, end];
      const [minX, maxX] = [Math.min(start.x, end.x), Math.max(start.x, end.x) + 1];
      const [minY, maxY] = [Math.min(start.y, end.y), Math.max(start.y, end.y) + 1];
      context.ui.selection.preview([
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY },
      ]);
    } else if (this.shape === SelectionShape.Lasso) {
      const last = this.points.at(-1);
      const { x, y } = context.end;
      // Skip points closer than a fifth of a cell to keep the polygon small.
      if (!last || Math.hypot(last.x - x, last.y - y) > 0.2) this.points.push({ x, y });
      context.ui.selection.preview(this.points);
    }
  }

  private commit(context: PatternEditorToolContext, mask: SelectionMask | undefined) {
    const current = context.ui.selection.get();
    if (!mask) {
      // A click replaces the selection with nothing, but doesn't change it in the add/subtract modes.
      if (this.mode === SelectionCombineMode.Replace) context.ui.selection.set(undefined);
      return;
    }
    context.ui.selection.set(
      current ? current.combine(mask, this.mode) : this.mode === SelectionCombineMode.Subtract ? undefined : mask,
      { refine: this.mode !== SelectionCombineMode.Replace },
    );
    context.ui.selection.selected(this);
  }
}

function cellAt(point: { x: number; y: number }) {
  return { x: Math.floor(point.x), y: Math.floor(point.y) };
}
