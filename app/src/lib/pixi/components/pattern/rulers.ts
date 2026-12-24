import { Bounds, Container, Graphics, Text, TextStyle } from "pixi.js";
import type { TextStyleOptions } from "pixi.js";

import { MAX_SCALE, STITCH_SCALE_FACTOR, DEFAULT_CONTAINER_OPTIONS } from "../../constants.ts";

const RULER_LABEL_TEXT_STYLE_OPTIONS: TextStyleOptions = {
  fontSize: 64,
  letterSpacing: 2,
  fill: "white",
};

/** Rulers always sit on an opaque black strip, so the labels look the same at any zoom. */
const RULER_BACKGROUND_COLOR = 0x000000;

/** The areas taken by the rulers (across their length), in cells. */
export interface RulerStrips {
  /** The top and bottom edges of the horizontal ruler. */
  top: { start: number; end: number };
  /** The left and right edges of the vertical ruler. */
  left: { start: number; end: number };
  labelScale: number;
}

export class Rulers extends Container {
  #width: number;
  #height: number;
  #interval: number;

  #previousZoom?: number;

  /**
   * The style shared by the labels of these rulers only.
   * Destroying an application destroys the styles of its texts, so a style shared between canvases
   * would lose its fill on all of them (e.g., after closing the image import dialog).
   */
  #labelStyle = new TextStyle(RULER_LABEL_TEXT_STYLE_OPTIONS);

  #stages = {
    horizontal: new Container({ ...DEFAULT_CONTAINER_OPTIONS, y: -0.25, label: "Horizontal Rulers" }),
    vertical: new Container({ ...DEFAULT_CONTAINER_OPTIONS, x: -0.25, label: "Vertical Rulers" }),
  };

  constructor() {
    super({ ...DEFAULT_CONTAINER_OPTIONS, label: "Rulers" });
    this.addChild(...Object.values(this.#stages));
  }

  /**
   * Sets the rulers' dimensions and interval.
   *
   * @param width - The width of the pattern in stitches.
   * @param height - The height of the pattern in stitches.
   * @param interval - The interval between major lines in stitches.
   */
  setRulers(width: number, height: number, interval: number) {
    this.#width = width;
    this.#height = height;
    this.#interval = interval;

    this.renderRulers();
  }

  /** The areas currently taken by the rulers: next to the pattern or, if there is no place, over its visible edge. */
  get strips(): RulerStrips {
    const { horizontal, vertical } = this.#stages;
    const top = horizontal.position.y - horizontal.pivot.y;
    const left = vertical.position.x - vertical.pivot.x;
    return {
      top: { start: top - horizontal.height, end: top },
      left: { start: left - vertical.width, end: left },
      labelScale: calculateRulersScale(this.#previousZoom),
    };
  }

  /**
   * Renders the rulers.
   *
   * @param zoom - The zoom level (1-100) to adjust the ruler position and scale.
   * @param bounds - The bounds of the viewport to adjust the ruler position.
   */
  renderRulers(zoom?: number, bounds?: Bounds) {
    if (zoom !== undefined && zoom !== this.#previousZoom) this.#previousZoom = zoom;
    this.drawRulers(calculateRulersScale(this.#previousZoom));

    if (bounds) {
      this.#adjustHorizontalRuler(bounds, zoom);
      this.#adjustVerticalRuler(bounds, zoom);
    }
  }

  private drawRulers(scale: number) {
    this.clear();

    // Draw horizontal ruler.
    const horizontalLabels: Text[] = [];
    for (let i = 0; i <= Math.ceil(this.#width / this.#interval); i++) {
      const value = Math.min(i * this.#interval, this.#width);

      const label = new Text({
        scale,
        anchor: { x: 0.5, y: 0 },
        text: value,
        style: this.#labelStyle,
      });
      label.position.set(value, -label.height);

      horizontalLabels.push(label);
    }
    this.#stages.horizontal.addChild(
      createBackground(horizontalLabels, "horizontal", this.#width),
      ...horizontalLabels,
    );

    // Draw vertical ruler.
    const verticalLabels: Text[] = [];
    for (let i = 0; i <= Math.ceil(this.#height / this.#interval); i++) {
      const value = Math.min(i * this.#interval, this.#height);

      const label = new Text({
        scale,
        anchor: { x: 0, y: 0.5 },
        text: value,
        style: this.#labelStyle,
      });
      label.position.set(-label.width, value);

      verticalLabels.push(label);
    }
    this.#stages.vertical.addChild(createBackground(verticalLabels, "vertical", this.#height), ...verticalLabels);
  }

  #adjustHorizontalRuler(bounds: Bounds, zoom = 1) {
    const rulerHeight = this.#stages.horizontal.height * zoom;

    const outOfBounds = bounds.y - rulerHeight < 0;
    if (outOfBounds) {
      this.#stages.horizontal.position.y = Math.abs(Math.min(0, bounds.y / zoom));
      this.#stages.horizontal.pivot.y = -this.#stages.horizontal.height;
    } else {
      this.#stages.horizontal.position.y = -0.25;
      this.#stages.horizontal.pivot.y = 0;
    }
  }

  #adjustVerticalRuler(bounds: Bounds, zoom = 1) {
    const rulerWidth = this.#stages.vertical.width * zoom;

    const outOfBounds = bounds.x - rulerWidth < 0;
    if (outOfBounds) {
      this.#stages.vertical.position.x = Math.abs(Math.min(0, bounds.x / zoom));
      this.#stages.vertical.pivot.x = -this.#stages.vertical.width;
    } else {
      this.#stages.vertical.position.x = -0.25;
      this.#stages.vertical.pivot.x = 0;
    }
  }

  private clear() {
    this.#stages.horizontal.removeChildren();
    this.#stages.vertical.removeChildren();
  }
}

/**
 * Creates an opaque strip behind the ruler labels.
 * It covers the whole ruler length plus the labels that stick out past its ends.
 */
function createBackground(labels: Text[], direction: "horizontal" | "vertical", length: number): Graphics {
  const thickness = Math.max(0, ...labels.map((l) => (direction === "horizontal" ? l.height : l.width)));
  const overhang = Math.max(0, ...labels.map((l) => (direction === "horizontal" ? l.width : l.height))) / 2;
  const background = new Graphics();
  if (direction === "horizontal") background.rect(-overhang, -thickness, length + overhang * 2, thickness);
  else background.rect(-thickness, -overhang, thickness, length + overhang * 2);
  // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type
  return background.fill({ color: RULER_BACKGROUND_COLOR });
}

function calculateRulersScale(zoom?: number): number {
  if (zoom) {
    const [max, min] = [4, 0.3];
    const normalizedLog = Math.log(zoom) / Math.log(MAX_SCALE);
    const coefficient = max - (max - min) * normalizedLog;
    return STITCH_SCALE_FACTOR * coefficient;
  }
  return STITCH_SCALE_FACTOR;
}
