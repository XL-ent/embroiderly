import { Container, Graphics, Text, TextStyle } from "pixi.js";

import { Guides } from "~/lib/pattern/";
import type { GuideAxis } from "~/lib/pattern/";

import { DEFAULT_CONTAINER_OPTIONS } from "../../constants.ts";

import type { RulerStrips } from "./rulers.ts";

const GUIDE_COLOR = 0xe0007a;
/** The width of the lines, in screen pixels. */
const LINE_WIDTH_PX = 2;

/** Draws the guides: lines over the pattern and handles with their positions over the rulers. */
export class GuidesView {
  /** Placed over the stitches, but under the rulers. */
  readonly lines = new Graphics({ ...DEFAULT_CONTAINER_OPTIONS, label: "Guides" });
  /** Placed over the rulers. */
  readonly handles = new Container({ ...DEFAULT_CONTAINER_OPTIONS, label: "Guide Handles" });

  #guides = new Guides();
  /** Half of the size of the handles along their rulers, in cells. */
  #handleReach = { vertical: 0, horizontal: 0 };
  // Not shared between canvases, since destroying an application destroys the styles of its texts.
  #labelStyle = new TextStyle({ fontSize: 64, fill: "white", fontWeight: "bold" });

  setVisible(value: boolean) {
    this.lines.visible = value;
    this.handles.visible = value;
  }

  setGuides(guides: Guides) {
    this.#guides = guides;
  }

  /** Returns the position of the guide whose handle takes the given position on the ruler. */
  findHandle(axis: GuideAxis, position: number) {
    return this.#guides.find(axis, position, this.#handleReach[axis]);
  }

  /**
   * Redraws the guides.
   * @param size The size of the fabric in cells.
   * @param zoom The size of a cell on the screen, in pixels.
   * @param strips The areas currently taken by the rulers.
   */
  render(size: { width: number; height: number }, zoom: number, strips: RulerStrips) {
    this.lines.clear();
    this.#handleReach = { vertical: 0, horizontal: 0 };
    for (const child of this.handles.removeChildren()) child.destroy();

    const vertical = this.#guides.vertical.filter((x) => x >= 0 && x <= size.width);
    const horizontal = this.#guides.horizontal.filter((y) => y >= 0 && y <= size.height);
    if (!vertical.length && !horizontal.length) return;

    for (const x of vertical) this.lines.moveTo(x, 0).lineTo(x, size.height);
    for (const y of horizontal) this.lines.moveTo(0, y).lineTo(size.width, y);
    this.lines.stroke({ color: GUIDE_COLOR, width: LINE_WIDTH_PX / zoom });

    // A handle that slid under the other ruler is hidden, like the labels of the rulers.
    const { top, left } = strips;
    for (const x of vertical) if (x >= left.end || x < left.start) this.#addHandle("vertical", x, strips);
    for (const y of horizontal) if (y >= top.end || y < top.start) this.#addHandle("horizontal", y, strips);
  }

  #addHandle(axis: GuideAxis, position: number, { top, left, labelScale }: RulerStrips) {
    const strip = axis === "vertical" ? top : left;
    const thickness = strip.end - strip.start;
    const center = (strip.start + strip.end) / 2;

    const label = new Text({ text: position, style: this.#labelStyle, scale: labelScale, anchor: 0.5 });
    // The label may be wider than the labels of the left ruler (e.g., "112.5").
    if (axis === "horizontal" && label.width > thickness) label.scale.set((labelScale * thickness) / label.width);

    const width = axis === "vertical" ? label.width + thickness * 0.3 : thickness;
    const height = axis === "vertical" ? thickness : label.height;
    const [x, y] = axis === "vertical" ? [position, center] : [center, position];
    label.position.set(x, y);
    this.#handleReach[axis] = Math.max(this.#handleReach[axis], (axis === "vertical" ? width : height) / 2);

    const background = new Graphics()
      .roundRect(x - width / 2, y - height / 2, width, height, height * 0.2)
      // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- `Graphics.fill`, not `Array.fill`.
      .fill({ color: GUIDE_COLOR });
    this.handles.addChild(background, label);
  }
}
