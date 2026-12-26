import { Container, Graphics, Ticker } from "pixi.js";
import type { DestroyOptions } from "pixi.js";

import type { SelectionMask } from "~/lib/selection/";

import { DEFAULT_CONTAINER_OPTIONS } from "../../constants.ts";

const SELECTION_COLOR = 0x1e6fff;

/** The dash length of the "marching ants" outline, in screen pixels. */
const DASH_PX = 4;
/** How fast the ants march, in screen pixels per second. */
const ANTS_SPEED_PX = 12;
/** How often the ants are redrawn: often enough to move smoothly, rarely enough to stay cheap. */
const ANTS_FRAME_MS = 70;

/** A part of the fragment drawn over the pattern while it's being moved. */
export interface FloatingPreview {
  /** The cells the fragment is lifted from (drawn in the fabric color). */
  holes: { x: number; y: number }[];
  /** The fragment's crosses at their new place. */
  cells: { x: number; y: number; color: number }[];
  fabricColor: number;
}

/**
 * Draws the current selection: a tinted area with a "marching ants" outline (black dashes moving over a white line),
 * the shape being drawn by a selection tool and the fragment being moved.
 */
export class SelectionView extends Container {
  #area = new Graphics();
  #floating = new Graphics();
  #outlineBase = new Graphics();
  #ants = new Graphics();
  #preview = new Graphics();

  #segments: [number, number, number, number][] = [];
  #zoom = 10;
  #phasePx = 0;
  #sinceRedraw = 0;
  #ticking = false;

  constructor() {
    super({ ...DEFAULT_CONTAINER_OPTIONS, label: "Selection" });
    this.addChild(this.#floating, this.#area, this.#outlineBase, this.#ants, this.#preview);
  }

  setSelection(mask: SelectionMask | undefined, { tint = true }: { tint?: boolean } = {}) {
    this.#area.clear();
    this.#outlineBase.clear();
    this.#segments = [];
    if (!mask || mask.isEmpty) {
      this.#ants.clear();
      this.#setTicking(false);
      return;
    }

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
    this.#area.fill({ color: SELECTION_COLOR, alpha: tint ? 0.12 : 0 });

    this.#segments = mask.outline();
    for (const [x1, y1, x2, y2] of this.#segments) this.#outlineBase.moveTo(x1, y1).lineTo(x2, y2);
    this.#outlineBase.stroke({ color: 0xffffff, pixelLine: true, width: 1 });

    this.#drawAnts();
    this.#setTicking(true);
  }

  /** Sets the current zoom (screen pixels per cell), so the dashes keep their length on screen. */
  setZoom(zoom: number) {
    if (zoom <= 0 || zoom === this.#zoom) return;
    this.#zoom = zoom;
    this.#drawAnts();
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

  /** Draws the fragment being moved (`undefined` clears it). */
  setFloating(preview: FloatingPreview | undefined) {
    this.#floating.clear();
    if (!preview) return;

    for (const { x, y } of preview.holes) this.#floating.rect(x, y, 1, 1);
    // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- `Graphics.fill`, not `Array.fill`.
    if (preview.holes.length) this.#floating.fill({ color: preview.fabricColor });

    // Group the cells by color to fill them in one call per color.
    const byColor = new Map<number, { x: number; y: number }[]>();
    for (const cell of preview.cells) {
      const cells = byColor.get(cell.color) ?? [];
      cells.push(cell);
      byColor.set(cell.color, cells);
    }
    for (const [color, cells] of byColor) {
      for (const { x, y } of cells) this.#floating.rect(x, y, 1, 1);
      // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- `Graphics.fill`, not `Array.fill`.
      this.#floating.fill({ color });
    }
  }

  override destroy(options?: DestroyOptions) {
    this.#setTicking(false);
    super.destroy(options);
  }

  #setTicking(value: boolean) {
    if (value === this.#ticking) return;
    this.#ticking = value;
    if (value) Ticker.shared.add(this.#tick, this);
    else Ticker.shared.remove(this.#tick, this);
  }

  #tick(ticker: Ticker) {
    this.#sinceRedraw += ticker.deltaMS;
    if (this.#sinceRedraw < ANTS_FRAME_MS) return;
    this.#phasePx = (this.#phasePx + (ANTS_SPEED_PX * this.#sinceRedraw) / 1000) % (DASH_PX * 2);
    this.#sinceRedraw = 0;
    this.#drawAnts();
  }

  /**
   * Draws black dashes along the outline.
   * The dash pattern depends only on the position along the line, so the dashes of adjacent cell sides join seamlessly.
   */
  #drawAnts() {
    this.#ants.clear();
    if (!this.#segments.length) return;

    const dash = DASH_PX / this.#zoom;
    const period = dash * 2;
    const phase = this.#phasePx / this.#zoom;

    for (const [x1, y1, x2, y2] of this.#segments) {
      const horizontal = y1 === y2;
      const from = horizontal ? x1 : y1;
      const to = horizontal ? x2 : y2;
      for (let s = Math.floor((from + phase) / period) * period - phase; s < to; s += period) {
        const a = Math.max(s, from);
        const b = Math.min(s + dash, to);
        if (b <= a) continue;
        if (horizontal) this.#ants.moveTo(a, y1).lineTo(b, y1);
        else this.#ants.moveTo(x1, a).lineTo(x1, b);
      }
    }
    this.#ants.stroke({ color: 0x000000, pixelLine: true, width: 1 });
  }
}
