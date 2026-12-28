import {
  Pattern,
  FullStitchKind,
  PartStitchKind,
  PartStitchDirection,
  LineStitch,
  LineStitchKind,
  NodeStitch,
  NodeStitchKind,
  ReferenceImageSettings,
} from "~/lib/pattern/";
import type { Stitch } from "~/lib/pattern/";
import type { SelectionMask } from "~/lib/selection/";
import type { ToolEventDetail } from "~/lib/types/";

import { BucketTool } from "./bucket.tool.ts";
import { CursorTool } from "./cursor.tool.ts";
import { EraserTool } from "./eraser.tool.ts";
import { EyedropperTool } from "./eyedropper.tool.ts";
import { MoveTool } from "./move.tool.ts";
import { SelectionShape, SelectionTool } from "./selection.tool.ts";
import { StitchTool, StitchCorner } from "./stitch.tool.ts";

export const tools = Object.freeze({
  FullStitch: new StitchTool(FullStitchKind.Full),

  PetiteStitch: new StitchTool(FullStitchKind.Petite),
  PetiteStitchTL: new StitchTool(FullStitchKind.Petite, { corner: StitchCorner.TopLeft }),
  PetiteStitchTR: new StitchTool(FullStitchKind.Petite, { corner: StitchCorner.TopRight }),
  PetiteStitchBR: new StitchTool(FullStitchKind.Petite, { corner: StitchCorner.BottomRight }),
  PetiteStitchBL: new StitchTool(FullStitchKind.Petite, { corner: StitchCorner.BottomLeft }),

  HalfStitch: new StitchTool(PartStitchKind.Half),
  HalfStitchForward: new StitchTool(PartStitchKind.Half, { direction: PartStitchDirection.Forward }),
  HalfStitchBackward: new StitchTool(PartStitchKind.Half, { direction: PartStitchDirection.Backward }),

  QuarterStitch: new StitchTool(PartStitchKind.Quarter),
  QuarterStitchTL: new StitchTool(PartStitchKind.Quarter, { corner: StitchCorner.TopLeft }),
  QuarterStitchTR: new StitchTool(PartStitchKind.Quarter, { corner: StitchCorner.TopRight }),
  QuarterStitchBR: new StitchTool(PartStitchKind.Quarter, { corner: StitchCorner.BottomRight }),
  QuarterStitchBL: new StitchTool(PartStitchKind.Quarter, { corner: StitchCorner.BottomLeft }),

  BackStitch: new StitchTool(LineStitchKind.Back),
  StraightStitch: new StitchTool(LineStitchKind.Straight),

  Bead: new StitchTool(NodeStitchKind.Bead),
  FrenchKnot: new StitchTool(NodeStitchKind.FrenchKnot),

  Eraser: new EraserTool(),
  Cursor: new CursorTool(),
  Eyedropper: new EyedropperTool(),
  Bucket: new BucketTool(),

  SelectRectangle: new SelectionTool(SelectionShape.Rectangle),
  SelectLasso: new SelectionTool(SelectionShape.Lasso),
  SelectMagicWand: new SelectionTool(SelectionShape.MagicWand),
  Move: new MoveTool(),
});

export interface PatternEditorTool {
  /** Tool's name. */
  readonly name: string;

  /** Tool's main action handler. */
  main(context: PatternEditorToolContext): Promise<void> | void;

  /** Tool's anti action handler. */
  anti?(context: PatternEditorToolContext): Promise<void> | void;

  /** Tool's release action handler. */
  release?(context: PatternEditorToolContext): Promise<void> | void;
}

export interface PatternEditorToolContext extends ToolEventDetail {
  /** The view of the current pattern being edited. */
  readonly pattern: Pattern;

  /** The index of the layer being edited. */
  readonly layerIndex: number;

  /**
   * A collection of functions that call the **real** API.
   * The API calls modify the pattern's state on the backend.
   */
  api: {
    /**
     * Adds a stitch to the pattern.
     * @param stitch The stitch to add.
     */
    addStitch(stitch: Stitch): Promise<void>;
    /**
     * Removes a known stitch from the pattern.
     * @param stitch The stitch to remove.
     */
    removeStitch(stitch: Stitch): Promise<void>;
    /**
     * Removes all stitches (Full, Petite, Half, Quarter) at the given raw pattern coordinates.
     * @param x Raw x coordinate within pattern bounds.
     * @param y Raw y coordinate within pattern bounds.
     */
    removeStitchAt(x: number, y: number): Promise<void>;

    /**
     * Changes the color of the crosses at the given cell to the selected palette color.
     * @param x The cell's column.
     * @param y The cell's row.
     * @param wholeColor Whether to recolor all crosses of the clicked color, not only the connected ones.
     */
    recolorAt(x: number, y: number, wholeColor: boolean): Promise<void>;

    updateReferenceImageSettings(settings: ReferenceImageSettings): Promise<void>;

    /** Starts a transaction. */
    startTransaction(): Promise<void>;
    /** Ends a transaction. */
    endTransaction(): Promise<void>;
  };

  /**
   * A collection of functions that call the **internal** API.
   * These functions modify the pattern's state on the frontend, but not the backend.
   */
  ui: {
    referenceImage: {
      /** Returns the current reference image settings. */
      getSettings(): ReferenceImageSettings | undefined;
      /** Focuses the reference image. */
      focus(): void;
      /** Blurs the reference image. */
      blur(): void;
    };

    selection: {
      /** Returns the current selection of the pattern. */
      get(): SelectionMask | undefined;
      /**
       * Replaces the selection of the pattern (`undefined` drops it).
       * With `refine`, the current selection is only corrected.
       */
      set(mask: SelectionMask | undefined, options?: { refine?: boolean }): void;
      /** Makes the magic wand select similar colors too. Without it, the wand selects only the same color. */
      wand?: {
        /** How different (`0..1`) the colors may be. */
        tolerance: number;
        /** Tells that the wand was used, and how to repeat it with another tolerance. */
        used(repeat: (tolerance: number) => SelectionMask): void;
      };
      /** Draws the shape of a selection being made (`undefined` clears it). */
      preview(points: { x: number; y: number }[] | undefined, closed?: boolean): void;
      /** Draws the selected crosses moved by the offset (`undefined` clears it). */
      previewMove(offset: { dx: number; dy: number } | undefined): void;
      /** Moves the selected crosses by the given number of cells. */
      move(dx: number, dy: number): Promise<void>;
      /** Tells that the tool made a selection (the editor switches to the move tool). */
      selected(tool: PatternEditorTool): void;
    };

    hint: {
      /**
       * Draws a hint for the given line stitch.
       * @param stitch The line stitch to draw a hint for.
       */
      drawLine(stitch: LineStitch): void;
      /**
       * Draws a hint for the given node stitch.
       * @param stitch The node stitch to draw a hint for.
       */
      drawNode(stitch: NodeStitch): void;
      /** Clears the current hint. */
      clear(): void;
    };
  };
}

export { StitchTool, EraserTool, CursorTool, EyedropperTool, BucketTool, SelectionTool, SelectionShape, MoveTool };
