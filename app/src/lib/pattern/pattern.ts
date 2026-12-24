import { b } from "@zorsh/zorsh";
import { NIL as NIL_UUID, stringify as stringifyUuid } from "uuid";

import { DisplayMode, DisplaySettings, Grid } from "./display.ts";
import { Fabric } from "./fabric.ts";
import { Guides } from "./guides.ts";
import { ReferenceImage, ReferenceImageSettings } from "./image.ts";
import { Layer, LayerVisibility, Layers } from "./layers.ts";
import { Palette, PaletteSettings } from "./palette.ts";
import type { PaletteItem, Symbol } from "./palette.ts";
import { PatternPdf } from "./pattern-pdf.ts";
import {
  FullStitch,
  FullStitchKind,
  PartStitch,
  PartStitchDirection,
  PartStitchKind,
  LineStitch,
  NodeStitch,
  stitchKey,
} from "./stitches.ts";
import type { Stitch } from "./stitches.ts";

export class PatternInfo {
  title: string;
  author: string;
  copyright: string;
  description: string;

  constructor(data?: b.infer<typeof PatternInfo.schema>) {
    this.title = data?.title ?? "";
    this.author = data?.author ?? "";
    this.copyright = data?.copyright ?? "";
    this.description = data?.description ?? "";
  }

  static readonly schema = b.struct({
    title: b.string(),
    author: b.string(),
    copyright: b.string(),
    description: b.string(),
  });

  static deserialize(data: Uint8Array) {
    return new PatternInfo(PatternInfo.schema.deserialize(data));
  }

  static serialize(data: PatternInfo) {
    return PatternInfo.schema.serialize(data);
  }
}

/**
 * Represents a pattern in the embroidery application.
 *
 * **Emits:**
 * - `stitch:add` - Fired when a stitch is added to the pattern.
 * - `stitch:remove` - Fired when a stitch is removed from the pattern.
 */
export class Pattern extends EventTarget {
  readonly id: string;

  #referenceImage?: ReferenceImage;

  #info: PatternInfo;
  #fabric: Fabric;
  #palette: Palette;
  #layers: Layers;

  #pdf: PatternPdf;

  #displaySettings: DisplaySettings;

  #guides: Guides;

  #effectiveDisplayMode: DisplayMode | undefined;

  constructor(data?: {
    id?: string | Uint8Array;

    referenceImage?: b.infer<typeof ReferenceImage.schema> | null;

    info?: b.infer<typeof PatternInfo.schema>;
    fabric?: b.infer<typeof Fabric.schema>;
    palette?: b.infer<typeof Palette.schema>;
    layers?: b.infer<typeof Layers.schema> | Layer[] | Layers;

    pdf?: Partial<b.infer<typeof PatternPdf.schema>>;

    displaySettings?: Partial<b.infer<typeof DisplaySettings.schema>>;

    guides?: b.infer<typeof Guides.schema>;
  }) {
    super();

    this.id = data?.id instanceof Uint8Array ? stringifyUuid(data.id) : (data?.id ?? NIL_UUID);

    if (data?.referenceImage) this.#referenceImage = new ReferenceImage(data.referenceImage);

    this.#info = new PatternInfo(data?.info);
    this.#fabric = new Fabric(data?.fabric);
    this.#palette = new Palette(data?.palette);
    this.#layers = new Layers(data?.layers);

    this.#pdf = new PatternPdf(data?.pdf);

    this.#displaySettings = new DisplaySettings(data?.displaySettings);

    this.#guides = new Guides(data?.guides);

    this.#effectiveDisplayMode = this.#displaySettings.displayMode;
  }

  /** Returns `true` if the pattern is a new, empty pattern. */
  get isNil(): boolean {
    return this.id === NIL_UUID;
  }

  static readonly schema = b.struct({
    id: b.bytes(16),

    referenceImage: b.option(ReferenceImage.schema),

    info: PatternInfo.schema,
    fabric: Fabric.schema,
    palette: Palette.schema,
    layers: Layers.schema,

    pdf: PatternPdf.schema,

    displaySettings: DisplaySettings.schema,

    guides: Guides.schema,
  });

  static deserialize(data: Uint8Array) {
    return new Pattern(Pattern.schema.deserialize(data));
  }

  get referenceImage() {
    return this.#referenceImage;
  }
  set referenceImage(image: ReferenceImage | undefined) {
    this.#referenceImage = image;
    this.dispatchEvent(new CustomEvent(PatternEvent.UpdateReferenceImage, { detail: image }));
  }
  // oxlint-disable-next-line accessor-pairs
  set referenceImageSettings(settings: ReferenceImageSettings) {
    if (!this.#referenceImage) return;
    this.#referenceImage.settings = settings;
    this.dispatchEvent(new CustomEvent(PatternEvent.UpdateReferenceImageSettings, { detail: settings }));
  }

  get info() {
    return this.#info;
  }
  set info(info: PatternInfo) {
    this.#info = info;
  }

  get palette() {
    return this.#palette;
  }

  get paletteDisplaySettings() {
    return this.#palette.settings;
  }
  set paletteDisplaySettings(settings: PaletteSettings) {
    this.#palette.settings = settings;
  }

  setPaletteItemSymbol(palindex: number, symbol: Symbol | undefined) {
    const item = this.#palette.get(palindex);
    if (!item) return;

    item.symbol = symbol;

    this.dispatchEvent(new CustomEvent(PatternEvent.SetPaletteItemSymbol, { detail: { palindex, symbol } }));
  }

  setPaletteItemThread(palindex: number, palitem: PaletteItem) {
    if (!this.#palette.get(palindex)) return;

    this.#palette.set(palindex, palitem);

    this.dispatchEvent(new CustomEvent(PatternEvent.SetPaletteItemThread, { detail: { palindex, palitem } }));
  }

  /**
   * Removes palette items and keeps stitches in sync with the backend:
   * stitches of the removed items are dropped, the palette indexes of the following items are shifted down.
   * Emits `ReindexPaletteItems` if any stitch was changed, so the canvas can be re-rendered.
   */
  removePaletteItems(palindexes: number[]) {
    const removed = [...new Set(palindexes)].sort((a, b) => a - b);
    for (const palindex of [...removed].reverse()) this.#palette.remove(palindex);

    const changed = this.#mapStitchPalindexes((palindex) => {
      if (removed.includes(palindex)) return undefined;
      return palindex - removed.filter((r) => r < palindex).length;
    });
    if (changed) this.dispatchEvent(new CustomEvent(PatternEvent.ReindexPaletteItems));
  }

  /**
   * Inserts a palette item and shifts the palette indexes of stitches at or after it, like the backend does.
   * Emits `ReindexPaletteItems` if any stitch was changed, so the canvas can be re-rendered.
   */
  insertPaletteItem(palindex: number, palitem: PaletteItem) {
    this.#palette.insert(palindex, palitem);
    const changed = this.#mapStitchPalindexes((index) => (index >= palindex ? index + 1 : index));
    if (changed) this.dispatchEvent(new CustomEvent(PatternEvent.ReindexPaletteItems));
  }

  /**
   * Updates the palette index of every stitch in all layers.
   * @param map Returns a new palette index, or `undefined` to remove the stitch.
   * @returns Whether any stitch was changed.
   */
  #mapStitchPalindexes(map: (palindex: number) => number | undefined) {
    let changed = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const update = (stitches: any[]) => {
      for (let i = stitches.length - 1; i >= 0; i--) {
        const stitch = stitches[i];
        const palindex = map(stitch.palindex);
        if (palindex === stitch.palindex) continue;
        changed = true;
        if (palindex === undefined) stitches.splice(i, 1);
        else stitch.palindex = palindex;
      }
    };
    for (const layer of this.#layers.items) {
      update(layer.fullstitches);
      update(layer.partstitches);
      update(layer.linestitches);
      update(layer.nodestitches);
    }
    return changed;
  }

  get fabric() {
    return this.#fabric;
  }
  set fabric(fabric: Fabric) {
    this.#fabric = fabric;
    this.dispatchEvent(new CustomEvent(PatternEvent.UpdateFabric, { detail: fabric }));
  }

  get grid() {
    return this.#displaySettings.grid;
  }
  set grid(grid: Grid) {
    this.#displaySettings.grid = grid;
    this.dispatchEvent(new CustomEvent(PatternEvent.UpdateGrid, { detail: grid }));
  }

  get guides() {
    return this.#guides;
  }
  set guides(guides: Guides) {
    this.#guides = guides;
    this.dispatchEvent(new CustomEvent(PatternEvent.UpdateGuides, { detail: guides }));
  }

  get layers() {
    return this.#layers;
  }

  /** Adds a stitch to the pattern on the given layer. */
  addStitch(layerIndex: number, stitch: Stitch) {
    const layer = this.#layers.get(layerIndex)!;

    if (stitch instanceof FullStitch) layer.fullstitches.push(stitch);
    else if (stitch instanceof PartStitch) layer.partstitches.push(stitch);
    else if (stitch instanceof LineStitch) layer.linestitches.push(stitch);
    else if (stitch instanceof NodeStitch) layer.nodestitches.push(stitch);

    this.dispatchEvent(new CustomEvent(PatternEvent.AddStitch, { detail: { layerIndex, stitch } }));
  }

  /**
   * Adds many stitches to the pattern on the given layer.
   * Small batches emit an event per stitch, large ones a single `RebuildStitches` event (re-rendering everything is cheaper).
   */
  addStitches(layerIndex: number, stitches: Stitch[]) {
    if (stitches.length < BULK_STITCHES_THRESHOLD) {
      for (const stitch of stitches) this.addStitch(layerIndex, stitch);
      return;
    }

    const layer = this.#layers.get(layerIndex)!;
    for (const stitch of stitches) {
      if (stitch instanceof FullStitch) layer.fullstitches.push(stitch);
      else if (stitch instanceof PartStitch) layer.partstitches.push(stitch);
      else if (stitch instanceof LineStitch) layer.linestitches.push(stitch);
      else if (stitch instanceof NodeStitch) layer.nodestitches.push(stitch);
    }
    this.dispatchEvent(new CustomEvent(PatternEvent.RebuildStitches));
  }

  /**
   * Removes many stitches from the pattern on the given layer.
   * Small batches emit an event per stitch, large ones a single `RebuildStitches` event.
   */
  removeStitches(layerIndex: number, stitches: Stitch[]) {
    if (stitches.length < BULK_STITCHES_THRESHOLD) {
      for (const stitch of stitches) this.removeStitch(layerIndex, stitch);
      return;
    }

    const keys = new Set(stitches.map((stitch) => stitchKey(stitch)));
    const layer = this.#layers.get(layerIndex)!;
    // Like `removeStitch`, only the first stitch equal to a removed one is dropped.
    const keep = <T extends Stitch>(array: T[]) =>
      array.filter((stitch) => {
        const key = stitchKey(stitch);
        if (!keys.has(key)) return true;
        keys.delete(key);
        return false;
      });
    layer.fullstitches = keep(layer.fullstitches);
    layer.partstitches = keep(layer.partstitches);
    layer.linestitches = keep(layer.linestitches);
    layer.nodestitches = keep(layer.nodestitches);
    this.dispatchEvent(new CustomEvent(PatternEvent.RebuildStitches));
  }

  /** Removes a stitch from the pattern on the given layer. */
  removeStitch(layerIndex: number, stitch: Stitch) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    function removeStitchFromArray(array: any[], stitch: any) {
      const index = array.findIndex((item) => item.equals(stitch));
      if (index !== -1) array.splice(index, 1);
    }

    const layer = this.#layers.get(layerIndex)!;

    if (stitch instanceof FullStitch) removeStitchFromArray(layer.fullstitches, stitch);
    else if (stitch instanceof PartStitch) removeStitchFromArray(layer.partstitches, stitch);
    else if (stitch instanceof LineStitch) removeStitchFromArray(layer.linestitches, stitch);
    else if (stitch instanceof NodeStitch) removeStitchFromArray(layer.nodestitches, stitch);

    this.dispatchEvent(new CustomEvent(PatternEvent.RemoveStitch, { detail: { layerIndex, stitch } }));
  }

  /**
   * Finds the topmost visible stitch (Full, Petite, Half, Quarter) that occupies the given point.
   *
   * Uses the same hit-testing rules as removing stitches at a point on the backend,
   * so the eyedropper and the eraser target the same stitch.
   * Layers are checked from top to bottom; hidden layers and hidden stitch types are skipped.
   * Within a layer, quarter stitches are checked first, then half, petite and full stitches (the reverse render order).
   *
   * @param x Raw x coordinate within pattern bounds.
   * @param y Raw y coordinate within pattern bounds.
   * @returns The found stitch or `undefined` if there is no visible stitch at the point.
   */
  findStitchAt(x: number, y: number): FullStitch | PartStitch | undefined {
    const [intX, intY] = [Math.trunc(x), Math.trunc(y)];
    const [fracX, fracY] = [x - intX, y - intY];
    const [snapX, snapY] = [fracX > 0.5 ? intX + 0.5 : intX, fracY > 0.5 ? intY + 0.5 : intY];
    const direction =
      (fracX < 0.5 && fracY > 0.5) || (fracX > 0.5 && fracY < 0.5)
        ? PartStitchDirection.Forward
        : PartStitchDirection.Backward;

    for (const layer of this.#layers.itemsInVisualOrder) {
      if (!layer.visible) continue;

      const findPart = (kind: PartStitchKind, sx: number, sy: number) =>
        layer.partstitches.find((s) => s.kind === kind && s.x === sx && s.y === sy && s.direction === direction);
      const findFull = (kind: FullStitchKind, sx: number, sy: number) =>
        layer.fullstitches.find((s) => s.kind === kind && s.x === sx && s.y === sy);

      const stitch =
        (layer.quarterstitchesVisible ? findPart(PartStitchKind.Quarter, snapX, snapY) : undefined) ??
        (layer.halfstitchesVisible ? findPart(PartStitchKind.Half, intX, intY) : undefined) ??
        (layer.petitestitchesVisible ? findFull(FullStitchKind.Petite, snapX, snapY) : undefined) ??
        (layer.fullstitchesVisible ? findFull(FullStitchKind.Full, intX, intY) : undefined);
      if (stitch) return stitch;
    }

    return undefined;
  }

  /** Inserts a layer. */
  insertLayer(index: number, layer: Layer) {
    this.#layers.insert(index, layer);
    this.dispatchEvent(new CustomEvent(PatternEvent.AddLayer, { detail: { index, layer } }));
  }

  /** Removes a layer. */
  removeLayer(index: number) {
    this.#layers.remove(index);
    this.dispatchEvent(new CustomEvent(PatternEvent.RemoveLayer, { detail: index }));
  }

  /** Updates layer visibility. */
  updateLayerVisibility(layerIndex: number, visibility: LayerVisibility) {
    const layer = this.#layers.get(layerIndex);
    if (layer) layer.setVisibility(visibility);
    this.dispatchEvent(new CustomEvent(PatternEvent.UpdateLayerVisibility, { detail: { layerIndex, visibility } }));
  }

  /** Reorders layers. */
  moveLayer(positions: number[]) {
    this.#layers.positions = positions;
    this.dispatchEvent(new CustomEvent(PatternEvent.MoveLayer, { detail: positions }));
  }

  get displaySettings() {
    return this.#displaySettings;
  }
  set displaySettings(settings: DisplaySettings) {
    this.#displaySettings = settings;
    // Sync #effectiveDisplayMode: keep it aligned with new displayMode.
    this.#effectiveDisplayMode = settings.displayMode;
    this.dispatchEvent(new CustomEvent(PatternEvent.UpdateDisplaySettings, { detail: settings }));
  }

  /**
   * Returns the effective display mode.
   * - When symbols are hidden, always returns a valid display mode (never `undefined`)
   * - When symbols are shown, returns the effective mode (can be `undefined` to hide stitches)
   */
  get displayMode() {
    return this.showSymbols ? this.#effectiveDisplayMode : this.#displaySettings.displayMode;
  }
  set displayMode(mode: DisplayMode | undefined) {
    this.#effectiveDisplayMode = mode;
    if (mode !== undefined) this.#displaySettings.displayMode = mode;

    this.dispatchEvent(new CustomEvent(PatternEvent.UpdateDisplayMode, { detail: this.displayMode }));
  }

  get showSymbols() {
    return this.#displaySettings.showSymbols;
  }

  get showGrid() {
    return this.#displaySettings.showGrid;
  }

  get showRulers() {
    return this.#displaySettings.showRulers;
  }

  get pdf() {
    return this.#pdf;
  }
  set pdf(pdf: PatternPdf) {
    this.#pdf = pdf;
  }
}

/** From this number of stitches, a batch change re-renders the whole pattern instead of updating stitch by stitch. */
const BULK_STITCHES_THRESHOLD = 200;

export const enum PatternEvent {
  UpdateReferenceImage = "image:set",
  UpdateReferenceImageSettings = "image:settings:update",

  UpdatePatternInfo = "pattern-info:update",

  UpdateFabric = "fabric:update",
  UpdateGrid = "grid:update",
  UpdateGuides = "guides:update",

  AddStitch = "stitches:add",
  RemoveStitch = "stitches:remove",
  /** Many stitches were added or removed at once, so all stitches must be re-rendered. */
  RebuildStitches = "stitches:rebuild",

  AddPaletteItem = "palette:add_palette_item",
  RemovePaletteItem = "palette:remove_palette_item",
  /** Palette indexes of stitches were shifted, so stitches must be re-rendered with new colors. */
  ReindexPaletteItems = "palette:reindex",
  UpdatePaletteDisplaySettings = "palette:update_display_settings",
  SetPaletteItemSymbol = "palette:set_symbol",
  SetPaletteItemThread = "palette:set_thread",

  UpdateDisplaySettings = "display:update",
  UpdateDisplayMode = "display:set_mode",

  UpdatePatternPdf = "pattern-pdf:update",

  AddLayer = "layers:add",
  RemoveLayer = "layers:remove",
  RenameLayer = "layers:rename",
  UpdateLayerVisibility = "layers:update_visibility",
  MoveLayer = "layers:move",
}
