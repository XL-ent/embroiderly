import { Container, WebGLRenderer } from "pixi.js";

import { DisplayMode } from "~/lib/pattern/";
import type { Pattern } from "~/lib/pattern/";
import type { LayerLayout } from "~/lib/types/";

import { PatternView } from "./components/";
import { TextureManager } from "./texture-manager.ts";
import { patternImageCellSize } from "./utils/pattern-image-size.ts";

/** What of the editor's state affects the look of the pattern, besides the display settings of the pattern itself. */
export interface PatternImageOptions {
  layerLayout?: LayerLayout;
  /** The palette item to highlight by fading stitches of all other colors. */
  highlightedPaletteItem?: number;
  /** Whether to show fabric-colored gaps between stitches. */
  showGaps?: boolean;
  /** Whether to leave out the fabric and the reference image. */
  transparent?: boolean;
  /** Whether to draw stitches on the fabric only, whatever the display settings of the pattern are. */
  designOnly?: boolean;
}

/** The image is rendered in tiles, since graphics cards limit the size of a texture. */
const TILE_SIZE = 1024;
/** Tiles are rendered larger and then scaled down, so that symbols and thin lines stay smooth. */
const SUPERSAMPLING = 2;

/** Draws the whole pattern the way the editor shows it, regardless of the zoom and position in the editor. */
export class PatternImageRenderer {
  #renderer: WebGLRenderer;
  #textureManager: TextureManager;
  #view: PatternView;
  #stage = new Container();

  /** The size of a stitch in the full-size image, in pixels. */
  readonly cellSize: number;

  private constructor(renderer: WebGLRenderer, textureManager: TextureManager, view: PatternView) {
    this.#renderer = renderer;
    this.#textureManager = textureManager;
    this.#view = view;
    this.#stage.addChild(view);

    const { width, height } = view.getContentArea();
    this.cellSize = patternImageCellSize(width, height);
    // The size of the ruler labels depends on the zoom.
    view.adjustZoom(this.cellSize);
  }

  static async create(pattern: Pattern, options: PatternImageOptions = {}) {
    const renderer = new WebGLRenderer();
    const size = TILE_SIZE * SUPERSAMPLING;
    await renderer.init({ width: size, height: size, resolution: 1, antialias: true, backgroundAlpha: 0 });

    const textureManager = new TextureManager(renderer);
    const view = new PatternView(pattern, textureManager);
    if (options.layerLayout) view.layerLayout = options.layerLayout;
    view.setHighlightedPaletteItem(options.highlightedPaletteItem);
    view.setShowGaps(options.showGaps ?? false);
    if (options.designOnly) {
      view.setDisplayMode(DisplayMode.Stitches);
      view.showDesignOnly();
    }
    if (options.transparent) view.hideBackground();
    // The view starts loading the image on its own, but doesn't tell when it's done.
    else if (pattern.referenceImage && !options.designOnly)
      await view.setReferenceImage(pattern.referenceImage, { fit: false });

    return new PatternImageRenderer(renderer, textureManager, view);
  }

  /** The size of the image with stitches of the given size, in pixels. */
  getSize(cellSize = this.cellSize) {
    const { left, top, right, bottom } = this.#edges(cellSize);
    return { width: right - left, height: bottom - top };
  }

  /** The edges of the image in pixels, where the pattern itself starts at a whole pixel, so the grid stays sharp. */
  #edges(cellSize: number) {
    const { minX, minY, maxX, maxY } = this.#view.getContentArea();
    return {
      left: Math.floor(minX * cellSize),
      top: Math.floor(minY * cellSize),
      right: Math.ceil(maxX * cellSize),
      bottom: Math.ceil(maxY * cellSize),
    };
  }

  /**
   * Draws the pattern.
   * @param options.cellSize The size of a stitch in pixels.
   * @param options.background The color under everything. The image is transparent without it.
   */
  async render(options: { cellSize?: number; background?: string } = {}): Promise<HTMLCanvasElement> {
    const cellSize = options.cellSize ?? this.cellSize;
    const { left, top } = this.#edges(cellSize);

    const canvas = document.createElement("canvas");
    Object.assign(canvas, this.getSize(cellSize));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Failed to create a canvas for the image");
    if (options.background) {
      context.fillStyle = options.background;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    const tile = TILE_SIZE * SUPERSAMPLING;
    this.#stage.scale.set(cellSize * SUPERSAMPLING);
    for (let y = 0; y < canvas.height; y += TILE_SIZE) {
      for (let x = 0; x < canvas.width; x += TILE_SIZE) {
        this.#stage.position.set(-(left + x) * SUPERSAMPLING, -(top + y) * SUPERSAMPLING);
        this.#renderer.render({ container: this.#stage, clear: true });
        // The rendered tile must be copied right away: the browser clears it once the task is over.
        context.drawImage(this.#renderer.canvas, 0, 0, tile, tile, x, y, TILE_SIZE, TILE_SIZE);
      }
      // Let the window respond between the rows of a large image.
      await new Promise((resolve) => {
        setTimeout(resolve);
      });
    }

    return canvas;
  }

  destroy() {
    this.#stage.destroy({ children: true });
    this.#renderer.destroy({ removeView: true });
    this.#textureManager.destroy();
  }
}
