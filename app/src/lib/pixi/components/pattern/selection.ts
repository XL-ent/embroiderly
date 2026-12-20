import { Container, Graphics } from "pixi.js";

import type { SelectionMask } from "~/lib/selection/";

import { DEFAULT_CONTAINER_OPTIONS } from "../../constants.ts";

const SELECTION_COLOR = 0x1e6fff;

/** Draws the current selection (a tinted area with an outline) and the shape being drawn by a selection tool. */
export class SelectionView extends Container {
  #area = new Graphics();
  #outline = new Graphics();
  #preview = new Graphics();

  constructor() {
    super({ ...DEFAULT_CONTAINER_OPTIONS, label: "Selection" });
    this.addChild(this.#area, this.#outline, this.#preview);
  }

  setSelection(mask: SelectionMask | undefined) {
    this.#area.clear();
    this.#outline.clear();
    if (!mask || mask.isEmpty) return;

    // Fill the selected cells row by row, merging adjacent cells into one rectangle.
    for (let y = 0; y < mask.height; y++) {
      let start = -1;
      for (let x = 0; x <= mask.width; x++) {
        const selected = x < mask.width && mask.has(x, y);
        if (selected && start === -1) start = x;
        if (!selected && start !== -1) {
          this.#area.rect(start, y, x - start, 1);
          start = -1;
        }
      }
    }
    // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- `Graphics.fill`, not `Array.fill`.
    this.#area.fill({ color: SELECTION_COLOR, alpha: 0.18 });

    for (const [x1, y1, x2, y2] of mask.outline()) this.#outline.moveTo(x1, y1).lineTo(x2, y2);
    this.#outline.stroke({ color: SELECTION_COLOR, pixelLine: true, width: 1 });
  }

  /**
   * Draws the shape of a selection being made.
   * @param points The shape's points in pattern coordinates.
   * @param closed Whether to close the shape (the lasso is drawn closed to show what will be selected).
   */
  setPreview(points: { x: number; y: number }[] | undefined, closed = true) {
    this.#preview.clear();
    if (!points || points.length < 2) return;

    this.#preview.moveTo(points[0]!.x, points[0]!.y);
    for (const point of points.slice(1)) this.#preview.lineTo(point.x, point.y);
    if (closed) this.#preview.closePath();
    this.#preview.stroke({ color: 0x000000, pixelLine: true, width: 1 });
  }
}
