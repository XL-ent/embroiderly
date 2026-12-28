import { Bounds, Container, Rectangle, RenderLayer } from "pixi.js";
import type { ColorSource, DestroyOptions } from "pixi.js";

import {
  DisplayMode,
  DisplaySettings,
  Fabric,
  FullStitch,
  FullStitchKind,
  Grid,
  Guides,
  Layer,
  Layers,
  LineStitch,
  LineStitchKind,
  NodeStitch,
  NodeStitchKind,
  PaletteItem,
  PartStitch,
  PartStitchDirection,
  PartStitchKind,
  Pattern,
  ReferenceImage,
  ReferenceImageSettings,
} from "~/lib/pattern/";
import type { GuideAxis, Stitch } from "~/lib/pattern/";
import type { SelectionMask } from "~/lib/selection/";
import { LayerLayout } from "~/lib/types/";

import { STITCH_SCALE_FACTOR } from "../../constants.ts";
import { TextureManager } from "../../texture-manager.ts";

import { FabricView } from "./fabric.ts";
import { GapsView } from "./gaps.ts";
import { GridView } from "./grid.ts";
import { GuidesView } from "./guides.ts";
import { ReferenceImageView } from "./image.ts";
import { Rulers } from "./rulers.ts";
import { SelectionView } from "./selection.ts";
import type { FloatingPreview } from "./selection.ts";
import {
  StitchGraphics,
  StitchGraphicsContainer,
  StitchParticle,
  StitchParticleContainer,
  StitchSymbol,
  StitchSymbolsContainer,
  StitchesHint,
} from "./stitches.ts";

const STITCH_TYPES_BEFORE_GRID = [
  "fullstitches",
  "petitestitches",
  "halfstitches",
  "quarterstitches",
  "symbols",
] as const;
/** The opacity of stitches whose color is not highlighted (see `PatternView.setHighlightedPaletteItem`). */
const FADED_STITCH_ALPHA = 0.15;

const STITCH_TYPES_AFTER_GRID = ["backstitches", "straightstitches", "frenchknots", "beads"] as const;

/** Other colors shown for the full crosses of a layer, while a change of their threads is only being previewed. */
export interface ColorPreview {
  layerIndex: number;
  /** The cells to show in other colors. All cells if omitted. */
  mask?: SelectionMask;
  /** The colors by the palette index. */
  colors: ReadonlyMap<number, ColorSource>;
}

interface LayerContainers {
  fullstitches: StitchParticleContainer;
  petitestitches: StitchParticleContainer;
  halfstitches: StitchParticleContainer;
  quarterstitches: StitchParticleContainer;
  symbols: StitchSymbolsContainer;
  backstitches: StitchGraphicsContainer;
  straightstitches: StitchGraphicsContainer;
  frenchknots: StitchGraphicsContainer;
  beads: StitchGraphicsContainer;
}

function createLayerContainers(layerIndex: number): LayerContainers {
  return {
    fullstitches: new StitchParticleContainer({ label: `Layer ${layerIndex} Full Stitches` }),
    petitestitches: new StitchParticleContainer({ label: `Layer ${layerIndex} Petite Stitches` }),
    halfstitches: new StitchParticleContainer({ label: `Layer ${layerIndex} Half Stitches` }),
    quarterstitches: new StitchParticleContainer({ label: `Layer ${layerIndex} Quarter Stitches` }),
    symbols: new StitchSymbolsContainer({ label: `Layer ${layerIndex} Symbols` }),
    backstitches: new StitchGraphicsContainer({
      label: `Layer ${layerIndex} Back Stitches`,
      eventMode: "passive",
      interactiveChildren: true,
    }),
    straightstitches: new StitchGraphicsContainer({
      label: `Layer ${layerIndex} Straight Stitches`,
      eventMode: "passive",
      interactiveChildren: true,
    }),
    frenchknots: new StitchGraphicsContainer({
      label: `Layer ${layerIndex} French Knots`,
      eventMode: "passive",
      interactiveChildren: true,
    }),
    beads: new StitchGraphicsContainer({
      label: `Layer ${layerIndex} Beads`,
      eventMode: "passive",
      interactiveChildren: true,
    }),
  };
}

export class PatternView extends Container {
  #textureManager: TextureManager;

  #palette: readonly PaletteItem[];
  #layers: Layers;

  #displayMode: DisplayMode | undefined;
  #showSymbols = false;

  /** The palette item whose stitches stay vivid while all other stitches are faded. */
  #highlightedPalindex: number | undefined;

  #colorPreview: ColorPreview | undefined;

  #referenceImage = new ReferenceImageView();

  #fabric = new FabricView();
  #grid = new GridView();
  #gaps = new GapsView();
  #rulers = new Rulers();
  #guides = new GuidesView();

  #zoom = 1;

  #layerLayout: LayerLayout = LayerLayout.ByLayerOrder;
  #layerContainers = new Map<number, LayerContainers>();

  #stitchesHint = new StitchesHint();
  #selection = new SelectionView();

  #overlay = new RenderLayer();

  constructor(pattern: Pattern, textureManager: TextureManager) {
    super({ label: "Pattern", isRenderGroup: true });
    this.#textureManager = textureManager;

    this.#palette = pattern.palette.items;
    this.#layers = pattern.layers;

    this.setFabric(pattern.fabric);
    this.setGrid(pattern.grid);

    if (pattern.referenceImage) this.setReferenceImage(pattern.referenceImage, { fit: false });

    // Initialize layer containers.
    for (const layer of pattern.layers.items) {
      this.#layerContainers.set(layer.index, createLayerContainers(layer.index));
    }

    // Set display settings.
    this.setShowSymbols(pattern.showSymbols);
    this.setShowGrid(pattern.showGrid);
    this.setShowRulers(pattern.showRulers);
    this.setDisplayMode(pattern.displayMode);

    // Add stitches from each layer to their containers.
    // This must be performed after display settings are set (textures need to be initialized).
    for (const layer of pattern.layers.items) {
      const lc = this.#layerContainers.get(layer.index)!;

      for (const stitch of layer.fullstitches) {
        this.addFullStitch(stitch, lc);
        this.addSymbol(stitch, lc);
      }
      for (const stitch of layer.partstitches) {
        this.addPartStitch(stitch, lc);
        this.addSymbol(stitch, lc);
      }
      for (const stitch of layer.linestitches) {
        this.addLineStitch(stitch, lc);
      }
      for (const stitch of layer.nodestitches) {
        this.addNodeStitch(stitch, lc);
      }
    }

    // Assemble the scene graph and wire the overlay.
    this.#rebuildSceneGraph();
    this.#overlay.attach(this.#referenceImage.controls);
  }

  override destroy(options?: DestroyOptions) {
    this.#palette = [];
    super.destroy(options);
  }

  setFabric(fabric: Fabric) {
    const { width, height } = fabric;
    this.#fabric.setFabric(fabric);
    this.#gaps.setGaps(width, height, fabric.color);

    // Set the container bounds.
    this.boundsArea = new Rectangle(0, 0, width, height);

    // If the grid is set, adjust it to the new fabric.
    const grid = this.#grid.original;
    if (grid) {
      this.#grid.setGrid(width, height, grid);
      this.#rulers.setRulers(width, height, grid.majorLinesInterval);
      this.#renderGuides();
    }
  }

  setGrid(grid: Grid) {
    const { width, height } = this.#fabric.original;
    this.#grid.setGrid(width, height, grid);
    this.#rulers.setRulers(width, height, grid.majorLinesInterval);
    this.#renderGuides();
  }

  /** Returns the position of the guide which can be grabbed at the given position on the ruler. */
  findGuideHandle(axis: GuideAxis, position: number) {
    return this.#guides.findHandle(axis, position);
  }

  /** Sets the guides. They are shown along with the rulers, since they are placed and removed there. */
  setGuides(guides: Guides) {
    this.#guides.setGuides(guides);
    this.#renderGuides();
  }

  #renderGuides() {
    this.#guides.render(this.#fabric.original, this.#zoom, this.#rulers.strips);
  }

  /**
   * Finds the ruler under the given point.
   * @returns The axis of guides placed on this ruler.
   */
  findRulerAt({ x, y }: { x: number; y: number }): GuideAxis | undefined {
    if (!this.#rulers.visible) return undefined;
    const { width, height } = this.#fabric.original;
    const { top, left } = this.#rulers.strips;
    // The vertical ruler is drawn over the horizontal one.
    if (x >= left.start && x < left.end && y >= 0 && y <= height) return "horizontal";
    if (y >= top.start && y < top.end && x >= 0 && x <= width) return "vertical";
    return undefined;
  }

  addStitch(stitch: Stitch, layerIndex: number) {
    const lc = this.#layerContainers.get(layerIndex);
    if (!lc) return;

    if (stitch instanceof FullStitch) this.addFullStitch(stitch, lc);
    else if (stitch instanceof PartStitch) this.addPartStitch(stitch, lc);
    else if (stitch instanceof LineStitch) this.addLineStitch(stitch, lc);
    else if (stitch instanceof NodeStitch) this.addNodeStitch(stitch, lc);

    this.addSymbol(stitch, lc);
  }

  removeStitch(stitch: Stitch, layerIndex: number) {
    const lc = this.#layerContainers.get(layerIndex);
    if (!lc) return;

    if (stitch instanceof FullStitch) this.removeFullStitch(stitch, lc);
    else if (stitch instanceof PartStitch) this.removePartStitch(stitch, lc);
    else if (stitch instanceof LineStitch) this.removeLineStitch(stitch, lc);
    else if (stitch instanceof NodeStitch) this.removeNodeStitch(stitch, lc);

    this.removeSymbol(stitch, lc);
  }

  updatePaletteItemSymbol(palindex: number) {
    for (const lc of this.#layerContainers.values()) {
      const toUpdate: StitchSymbol[] = [];

      for (const child of lc.symbols.children) {
        const symbol = child as StitchSymbol;
        if (symbol.stitch.palindex === palindex) toUpdate.push(symbol);
      }

      for (const symbol of toUpdate) {
        lc.symbols.removeStitch(symbol.stitch);
        this.addSymbol(symbol.stitch, lc);
      }
    }
  }

  /** Shows full crosses in other colors (`undefined` brings back their own ones). The stitches stay the same. */
  setColorPreview(preview: ColorPreview | undefined) {
    const layers = new Set([this.#colorPreview?.layerIndex, preview?.layerIndex]);
    this.#colorPreview = preview;
    for (const index of layers) {
      const container = index === undefined ? undefined : this.#layerContainers.get(index)?.fullstitches;
      if (!container) continue;
      const active = preview?.layerIndex === index ? preview : undefined;
      for (const child of container.particleChildren) {
        const { stitch } = child as StitchParticle;
        const { x, y, palindex } = stitch as FullStitch;
        const color = !active || (active.mask && !active.mask.has(x, y)) ? undefined : active.colors.get(palindex);
        (child as StitchParticle).tint = color ?? this.#palette[palindex]!.color;
      }
      // Particles have static colors, so the container must be told to re-upload them.
      container.update();
    }
  }

  /** Recolors all stitches that reference the given palette item. */
  updatePaletteItemColor(palindex: number) {
    const color = this.#palette[palindex]!.color;

    for (const lc of this.#layerContainers.values()) {
      // Particles have static colors, so the container must be told to re-upload them.
      for (const container of [lc.fullstitches, lc.petitestitches, lc.halfstitches, lc.quarterstitches]) {
        let changed = false;
        for (const child of container.particleChildren) {
          const particle = child as StitchParticle;
          if (particle.stitch.palindex !== palindex) continue;
          particle.tint = color;
          changed = true;
        }
        if (changed) container.update();
      }

      // Line stitches have the color baked into their strokes, so they are redrawn.
      for (const container of [lc.backstitches, lc.straightstitches]) {
        const toRedraw = container.children.filter(
          (child) => (child as StitchGraphics).stitch.palindex === palindex,
        ) as StitchGraphics[];
        for (const graphics of toRedraw) {
          graphics.removeFromParent();
          graphics.destroy();
          this.addLineStitch(graphics.stitch as LineStitch, lc);
        }
      }

      for (const container of [lc.frenchknots, lc.beads]) {
        for (const child of container.children) {
          const graphics = child as StitchGraphics;
          if (graphics.stitch.palindex === palindex) graphics.tint = color;
        }
      }
    }
  }

  /**
   * Highlights stitches of the given palette item by fading all other stitches.
   * @param palindex The palette item to highlight, or `undefined` to show all stitches normally.
   */
  setHighlightedPaletteItem(palindex: number | undefined) {
    if (palindex === this.#highlightedPalindex) return;
    this.#highlightedPalindex = palindex;

    for (const lc of this.#layerContainers.values()) {
      // Particles have static colors (alpha is a part of them), so the container must be told to re-upload them.
      for (const container of [lc.fullstitches, lc.petitestitches, lc.halfstitches, lc.quarterstitches]) {
        for (const child of container.particleChildren) {
          const particle = child as StitchParticle;
          particle.alpha = this.#stitchAlpha(particle.stitch.palindex);
        }
        container.update();
      }

      for (const container of [lc.symbols, lc.backstitches, lc.straightstitches, lc.frenchknots, lc.beads]) {
        for (const child of container.children) {
          const item = child as StitchGraphics | StitchSymbol;
          item.alpha = this.#stitchAlpha(item.stitch.palindex);
        }
      }
    }
  }

  #stitchAlpha(palindex: number) {
    return this.#highlightedPalindex === undefined || this.#highlightedPalindex === palindex ? 1 : FADED_STITCH_ALPHA;
  }

  private addSymbol(stitch: Stitch, lc: LayerContainers) {
    if (stitch instanceof LineStitch || stitch instanceof NodeStitch) return;

    const palitem = this.#palette[stitch.palindex]!;
    const symbol = new StitchSymbol(stitch, palitem.symbol);
    symbol.alpha = this.#stitchAlpha(stitch.palindex);

    lc.symbols.addStitch(symbol);
  }

  private removeSymbol(stitch: Stitch, lc: LayerContainers) {
    lc.symbols.removeStitch(stitch);
  }

  private addFullStitch(stitch: FullStitch, lc: LayerContainers) {
    const { x, y, palindex, kind } = stitch;

    const particle = new StitchParticle(stitch, {
      texture: kind === FullStitchKind.Full ? lc.fullstitches.texture : lc.petitestitches.texture,
      x,
      y,
      tint: this.#palette[palindex]!.color,
      alpha: this.#stitchAlpha(palindex),
      scaleX: STITCH_SCALE_FACTOR,
      scaleY: STITCH_SCALE_FACTOR,
    });

    if (kind === FullStitchKind.Full) lc.fullstitches.addStitch(particle);
    else lc.petitestitches.addStitch(particle);
  }

  private removeFullStitch(stitch: FullStitch, lc: LayerContainers) {
    if (stitch.kind === FullStitchKind.Full) lc.fullstitches.removeStitch(stitch);
    else lc.petitestitches.removeStitch(stitch);
  }

  private addPartStitch(stitch: PartStitch, lc: LayerContainers) {
    const { x, y, palindex, kind, direction } = stitch;

    const particle = new StitchParticle(stitch, {
      texture: kind === PartStitchKind.Half ? lc.halfstitches.texture : lc.quarterstitches.texture,
      x,
      y,
      tint: this.#palette[palindex]!.color,
      alpha: this.#stitchAlpha(palindex),
      scaleX: direction === PartStitchDirection.Forward ? STITCH_SCALE_FACTOR : -STITCH_SCALE_FACTOR,
      scaleY: STITCH_SCALE_FACTOR,
      anchorX: direction === PartStitchDirection.Forward ? 0 : 1,
    });

    if (kind === PartStitchKind.Half) lc.halfstitches.addStitch(particle);
    else lc.quarterstitches.addStitch(particle);
  }

  private removePartStitch(stitch: PartStitch, lc: LayerContainers) {
    if (stitch.kind === PartStitchKind.Half) lc.halfstitches.removeStitch(stitch);
    else lc.quarterstitches.removeStitch(stitch);
  }

  private addLineStitch(stitch: LineStitch, lc: LayerContainers) {
    const { x, y, palindex } = stitch;

    const start = { x: x[0], y: y[0] };
    const end = { x: x[1], y: y[1] };

    const graphics = new StitchGraphics(stitch)
      .moveTo(start.x, start.y)
      .lineTo(end.x, end.y)
      // Draw a line with a larger width to make it look like a border.
      .stroke({ width: 0.225, color: 0x000000, cap: "round" })
      .moveTo(start.x, start.y)
      .lineTo(end.x, end.y)
      // Draw a line with a smaller width to make it look like a fill.
      .stroke({ width: 0.2, color: this.#palette[palindex]!.color, cap: "round" });
    graphics.eventMode = "static";
    graphics.alpha = this.#stitchAlpha(palindex);

    if (stitch.kind === LineStitchKind.Back) lc.backstitches.addStitch(graphics);
    else lc.straightstitches.addStitch(graphics);
  }

  private removeLineStitch(stitch: LineStitch, lc: LayerContainers) {
    if (stitch.kind === LineStitchKind.Back) lc.backstitches.removeStitch(stitch);
    else lc.straightstitches.removeStitch(stitch);
  }

  private addNodeStitch(stitch: NodeStitch, lc: LayerContainers) {
    const { x, y, palindex, kind, rotated } = stitch;
    const palitem = this.#palette[palindex]!;

    const graphics = new StitchGraphics(stitch, this.#textureManager.getNodeTexture(kind));
    graphics.eventMode = "static";
    graphics.tint = palitem.color;
    graphics.alpha = this.#stitchAlpha(palindex);
    graphics.pivot.set(graphics.width / 2, graphics.height / 2);
    graphics.scale.set(STITCH_SCALE_FACTOR);
    graphics.position.set(x, y);
    if (rotated) graphics.angle = 90;

    if (kind === NodeStitchKind.FrenchKnot) lc.frenchknots.addStitch(graphics);
    else lc.beads.addStitch(graphics);
  }

  private removeNodeStitch(stitch: NodeStitch, lc: LayerContainers) {
    if (stitch.kind === NodeStitchKind.FrenchKnot) lc.frenchknots.removeStitch(stitch);
    else lc.beads.removeStitch(stitch);
  }

  setDisplayMode(displayMode: DisplayMode | undefined) {
    this.#displayMode = displayMode;
    for (const [index, lc] of this.#layerContainers) {
      const layer = this.#layers.get(index);
      if (layer) this.#syncLayerContainers(lc, layer);
    }
  }

  setShowSymbols(value: boolean) {
    this.#showSymbols = value;
    this.setDisplayMode(this.#displayMode);
  }

  setShowGrid(value: boolean) {
    this.#grid.visible = value;
    this.#grid.renderable = value;
  }

  /** Shows fabric-colored gaps between stitches, on top of any display mode. */
  setShowGaps(value: boolean) {
    this.#gaps.visible = value;
    this.#gaps.renderable = value;
  }

  setShowRulers(value: boolean) {
    this.#rulers.visible = value;
    this.#rulers.renderable = value;
    this.#guides.setVisible(value);
  }

  setDisplaySettings(settings: DisplaySettings) {
    this.setDisplayMode(settings.displayMode);
    this.setShowSymbols(settings.showSymbols);
    this.setShowGrid(settings.showGrid);
    this.setShowRulers(settings.showRulers);
  }

  addLayer(layerIndex: number) {
    const lc = createLayerContainers(layerIndex);
    this.#shiftLayerContainers((index) => (index >= layerIndex ? index + 1 : index));
    this.#layerContainers.set(layerIndex, lc);

    const layer = this.#layers.get(layerIndex);
    if (layer) this.#syncLayerContainers(lc, layer);

    this.#rebuildSceneGraph();
  }

  removeLayer(layerIndex: number) {
    const lc = this.#layerContainers.get(layerIndex);
    if (!lc) return;

    this.#layerContainers.delete(layerIndex);
    this.#shiftLayerContainers((index) => (index > layerIndex ? index - 1 : index));
    for (const container of Object.values(lc)) container.destroy({ children: true });

    this.#rebuildSceneGraph();
  }

  /** Moves the containers to the new indexes of their layers. */
  #shiftLayerContainers(shift: (index: number) => number) {
    this.#layerContainers = new Map([...this.#layerContainers].map(([index, lc]) => [shift(index), lc]));
  }

  updateLayerVisibility(layerIndex: number) {
    const lc = this.#layerContainers.get(layerIndex);
    const layer = this.#layers.get(layerIndex);
    if (lc && layer) this.#syncLayerContainers(lc, layer);
  }

  reorderLayers() {
    this.#rebuildSceneGraph();
  }

  get layerLayout() {
    return this.#layerLayout;
  }
  set layerLayout(value: LayerLayout) {
    if (value === this.#layerLayout) return;
    this.#layerLayout = value;
    this.#rebuildSceneGraph();
  }

  #rebuildSceneGraph() {
    this.removeChildren();

    const visualLayers = this.#layers.itemsInVisualOrder
      .reverse()
      .map((l) => this.#layerContainers.get(l.index))
      .filter(Boolean) as LayerContainers[];

    const [stitchTypesBeforeGrid, stitchTypesAfterGrid] =
      this.#layerLayout === LayerLayout.ByLayerOrder
        ? this.#assembleLayerFirstOrder(visualLayers)
        : this.#assembleStitchFirstOrder(visualLayers);

    this.addChild(
      this.#fabric,
      this.#referenceImage,
      ...stitchTypesBeforeGrid,
      this.#grid,
      this.#gaps,
      ...stitchTypesAfterGrid,
      this.#stitchesHint,
      this.#selection,
      this.#guides.lines,
      this.#rulers,
      this.#guides.handles,
      this.#overlay,
    );
  }

  #assembleStitchFirstOrder(layers: LayerContainers[]): [Container[], Container[]] {
    const beforeGrid: Container[] = [];
    for (const type of STITCH_TYPES_BEFORE_GRID) {
      for (const lc of layers) beforeGrid.push(lc[type]);
    }

    const afterGrid: Container[] = [];
    for (const type of STITCH_TYPES_AFTER_GRID) {
      for (const lc of layers) afterGrid.push(lc[type]);
    }

    return [beforeGrid, afterGrid];
  }

  #assembleLayerFirstOrder(layers: LayerContainers[]): [Container[], Container[]] {
    const beforeGrid: Container[] = [];
    const afterGrid: Container[] = [];

    for (const lc of layers) {
      for (const type of STITCH_TYPES_BEFORE_GRID) beforeGrid.push(lc[type]);
      for (const type of STITCH_TYPES_AFTER_GRID) afterGrid.push(lc[type]);
    }

    return [beforeGrid, afterGrid];
  }

  #syncLayerContainers(lc: LayerContainers, layer: Layer) {
    const d = Boolean(this.#displayMode);
    const l = layer.visible;

    if (this.#displayMode) {
      lc.fullstitches.texture = this.#textureManager.getFullStitchTexture(this.#displayMode, FullStitchKind.Full); // oxfmt-ignore
      lc.petitestitches.texture = this.#textureManager.getFullStitchTexture(this.#displayMode, FullStitchKind.Petite); // oxfmt-ignore
      lc.halfstitches.texture = this.#textureManager.getPartStitchTexture(this.#displayMode, PartStitchKind.Half); // oxfmt-ignore
      lc.quarterstitches.texture = this.#textureManager.getPartStitchTexture(this.#displayMode, PartStitchKind.Quarter); // oxfmt-ignore
    }

    lc.fullstitches.visible = l && layer.fullstitchesVisible && d;
    lc.petitestitches.visible = l && layer.petitestitchesVisible && d;
    lc.halfstitches.visible = l && layer.halfstitchesVisible && d;
    lc.quarterstitches.visible = l && layer.quarterstitchesVisible && d;
    lc.symbols.visible = l && this.#showSymbols;
    lc.symbols.renderable = l && this.#showSymbols;
    lc.backstitches.visible = l && layer.backstitchesVisible;
    lc.straightstitches.visible = l && layer.straightstitchesVisible;
    lc.frenchknots.visible = l && layer.frenchknotsVisible;
    lc.beads.visible = l && layer.beadsVisible;
  }

  async setReferenceImage(
    image: ReferenceImage,
    options?: {
      /**
       * Whether to fit the image withing the pattern or not.
       * It is useful to scale a new image down for a better look.
       * @default true
       */
      fit?: boolean;
    },
  ) {
    // Set the image and its settings.
    await this.#referenceImage.setImage(image);

    if (options?.fit ?? true) {
      const { width, height } = this.#fabric;
      this.#referenceImage.fit(width, height);
    }
  }

  removeReferenceImage() {
    this.#referenceImage.removeImage();
  }

  focusReferenceImage() {
    this.#referenceImage.focus();
  }

  blurReferenceImage() {
    this.#referenceImage.blur();
  }

  get referenceImageSettings() {
    return this.#referenceImage.settings;
  }
  set referenceImageSettings(settings: ReferenceImageSettings) {
    this.#referenceImage.settings = settings;
  }

  /**
   * Hides what lies under the stitches: the fabric and the reference image.
   * The gaps between the stitches become see-through instead of being painted in the fabric color.
   */
  hideBackground() {
    this.#fabric.visible = false;
    this.#referenceImage.visible = false;
    this.#gaps.blendMode = "erase";
  }

  /** Leaves only the design itself on the fabric: no symbols, grid, rulers and reference image. */
  showDesignOnly() {
    this.setShowSymbols(false);
    this.setShowGrid(false);
    this.setShowRulers(false);
    this.#referenceImage.visible = false;
  }

  /** The area taken by the pattern (in stitches) along with the rulers around it, if they are shown. */
  getContentArea() {
    const area = new Bounds(0, 0, this.#fabric.original.width, this.#fabric.original.height);
    if (this.#rulers.visible) area.addBounds(this.#rulers.getLocalBounds());
    return area;
  }

  drawLineHint(stitch: LineStitch) {
    const palitem = this.#palette[stitch.palindex]!;
    this.#stitchesHint.drawLine(stitch, palitem.color);
  }

  drawNodeHint(stitch: NodeStitch) {
    const palitem = this.#palette[stitch.palindex]!;
    this.#stitchesHint.drawNode(stitch, palitem.color, this.#textureManager.getNodeTexture(stitch.kind));
  }

  clearHint() {
    this.#stitchesHint.clear();
  }

  setSelection(mask: SelectionMask | undefined, options?: { tint?: boolean }) {
    this.#selection.setSelection(mask, options);
  }

  setFloatingPreview(preview: FloatingPreview | undefined) {
    this.#selection.setFloating(preview);
  }

  setSelectionPreview(points: { x: number; y: number }[] | undefined, closed?: boolean) {
    this.#selection.setPreview(points, closed);
  }

  /**
   * Adjusts the zoom level of the pattern view.
   * @param zoom - The zoom level in range 1 to 100.
   * @param bounds - The bounds of the viewport to adjust the ruler position.
   */
  adjustZoom(zoom: number, bounds?: Bounds) {
    this.#selection.setZoom(zoom);
    this.#grid.renderGrid();
    this.#rulers.renderRulers(zoom, bounds);
    this.#zoom = zoom;
    this.#renderGuides();
  }
}
