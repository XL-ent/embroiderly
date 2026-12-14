import { Graphics } from "pixi.js";
import type { ColorSource } from "pixi.js";

import { DEFAULT_CONTAINER_OPTIONS } from "../../constants.ts";

/** The width of a gap between neighbouring stitches, in stitches. */
const GAP_WIDTH = 0.12;

/**
 * Draws fabric-colored lines between all cells, so stitches look separated like on real fabric.
 * It is drawn above the grid, hiding the grid lines between stitches.
 */
export class GapsView extends Graphics {
  constructor() {
    super({ ...DEFAULT_CONTAINER_OPTIONS, label: "Gaps", visible: false, renderable: false });
  }

  /**
   * Renders the gaps.
   *
   * @param width - The width of the pattern in stitches.
   * @param height - The height of the pattern in stitches.
   * @param color - The fabric color.
   */
  setGaps(width: number, height: number, color: ColorSource) {
    this.clear();

    for (let i = 0; i <= width; i++) {
      this.moveTo(i, 0);
      this.lineTo(i, height);
    }
    for (let i = 0; i <= height; i++) {
      this.moveTo(0, i);
      this.lineTo(width, i);
    }

    this.stroke({ color, width: GAP_WIDTH });
  }
}
