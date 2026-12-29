import { isEqual } from "es-toolkit";
import { defineStore } from "pinia";
import { shallowRef, triggerRef } from "vue";

import { useEditor } from "~/composables";
import {
  Pattern,
  Fabric,
  Grid,
  Guides,
  LayerVisibility,
  PaletteItem,
  PaletteSettings,
  SortPaletteBy,
  SetSymbolData,
  SetThreadData,
  DisplayMode,
  DisplaySettings,
  PatternInfo,
  ReferenceImageSettings,
  PatternPdf,
  serializeStitch,
  serializeStitches,
} from "~/lib/pattern/";
import type { BrandPaletteItem, Stitch, Symbol } from "~/lib/pattern/";
import { readPatternMeta, withPatternImages, withPatternMeta } from "~/pdf-export/lib/meta/";
import type { PatternImageChanges, PatternMeta } from "~/pdf-export/lib/meta/";
import { MetricsService } from "~/services";

import { useEditorStateStore } from "./useEditorStateStore.ts";

export const usePatternStore = defineStore("embroiderly-pattern", () => {
  const { editor, events } = useEditor();
  const editorStateStore = useEditorStateStore();

  const pattern = shallowRef(new Pattern());

  function setPattern(value?: Pattern) {
    pattern.value = value ?? new Pattern();
  }

  async function setReferenceImage(image: File) {
    if (pattern.value.isNil) return;
    await editor.setReferenceImage(pattern.value.id, new Uint8Array(await image.arrayBuffer()));
    MetricsService.captureReferenceImageSet(image);
  }
  async function removeReferenceImage() {
    if (pattern.value.isNil) return;
    await editor.removeReferenceImage(pattern.value.id);
    MetricsService.captureReferenceImageRemoved();
  }
  events.on("image:set", (image) => {
    pattern.value.referenceImage = image;
    triggerRef(pattern);
  });

  async function updateReferenceImageSettings(settings: ReferenceImageSettings) {
    if (pattern.value.isNil) return;
    await editor.updateReferenceImageSettings(pattern.value.id, ReferenceImageSettings.serialize(settings));
    MetricsService.captureReferenceImageSettingsUpdated(settings);
  }
  events.on("image:settings:update", (settings) => {
    if (pattern.value.referenceImage) pattern.value.referenceImage.settings = settings;
  });

  async function updatePatternInfo(patternInfo: PatternInfo) {
    if (pattern.value.isNil) return;
    await editor.updatePatternInfo(pattern.value.id, PatternInfo.serialize(patternInfo));
    MetricsService.capturePatternInfoUpdated(patternInfo);
  }
  events.on("pattern-info:update", (info) => {
    pattern.value.info = info;
  });

  async function updateFabric(fabric: Fabric) {
    if (pattern.value.isNil) return;
    await editor.updateFabric(pattern.value.id, Fabric.serialize(fabric));
    MetricsService.captureFabricUpdated(fabric);
  }
  events.on("fabric:update", (fabric) => {
    pattern.value.fabric = fabric;
  });

  /**
   * Crops the fabric to the stitches of all layers, removing the empty rows and columns around them.
   * Returns `false` if there is nothing to crop.
   */
  async function cropFabricToStitches() {
    if (pattern.value.isNil) return false;
    return await editor.cropFabricToStitches(pattern.value.id);
  }

  async function updateGrid(grid: Grid) {
    if (pattern.value.isNil) return;
    await editor.updateGrid(pattern.value.id, Grid.serialize(grid));
    MetricsService.captureGridUpdated(grid);
  }
  events.on("grid:update", (grid) => {
    pattern.value.grid = grid;
  });

  async function updateGuides(guides: Guides) {
    if (pattern.value.isNil) return;
    await editor.updateGuides(pattern.value.id, Guides.serialize(guides));
  }
  events.on("guides:update", (guides) => {
    pattern.value.guides = guides;
    triggerRef(pattern);
  });

  async function addPaletteItem(palitem: PaletteItem) {
    if (pattern.value.isNil) return;
    await editor.addPaletteItem(pattern.value.id, PaletteItem.serialize(palitem));
    MetricsService.capturePaletteItemAdded(palitem);
  }
  events.on("palette:add_palette_item", ({ palitem, palindex }) => {
    pattern.value.insertPaletteItem(palindex, palitem);
    triggerRef(pattern);
  });

  async function removePaletteItem(...paletteItemIndexes: number[]) {
    if (pattern.value.isNil) return;
    const removedItems = paletteItemIndexes
      .map((idx) => pattern.value.palette.get(idx))
      .filter((item): item is PaletteItem => item !== undefined);
    await editor.removePaletteItems(pattern.value.id, new Uint32Array(paletteItemIndexes));
    MetricsService.capturePaletteItemsRemoved(removedItems);
  }
  events.on("palette:remove_palette_item", (palindexes) => {
    pattern.value.removePaletteItems(palindexes);
    triggerRef(pattern);
  });

  async function updatePaletteDisplaySettings(settings: PaletteSettings) {
    if (pattern.value.isNil) return;
    await editor.updatePaletteDisplaySettings(pattern.value.id, PaletteSettings.serialize(settings));
    MetricsService.capturePaletteDisplaySettingsUpdated(settings);
  }
  events.on("palette:update_display_settings", (settings) => {
    pattern.value.paletteDisplaySettings = settings;
    triggerRef(pattern);
  });

  async function sortPaletteBy(sortBy: SortPaletteBy) {
    if (pattern.value.isNil) return;
    await editor.sortPalette(pattern.value.id, sortBy);
    MetricsService.capturePaletteSorted(sortBy, pattern.value.palette);
  }
  events.on("palette:sort", (positions) => {
    pattern.value.palette.positions = positions;
    triggerRef(pattern);
  });

  async function reorderPaletteItems(oldPosition: number, newPosition: number) {
    if (pattern.value.isNil) return;
    await editor.reorderPaletteItems(pattern.value.id, oldPosition, newPosition);
    MetricsService.capturePaletteItemsReordered();
  }
  events.on("palette:reorder", (positions) => {
    pattern.value.palette.positions = positions;
    triggerRef(pattern);
  });

  async function setPaletteItemSymbol(palindex: number, symbol?: Symbol) {
    if (pattern.value.isNil) return;
    await editor.setPaletteItemSymbol(pattern.value.id, SetSymbolData.serialize({ palindex, symbol }));
    MetricsService.capturePaletteItemSymbolSet(symbol);
  }
  events.on("palette:set_symbol", ({ palindex, symbol }) => {
    pattern.value.setPaletteItemSymbol(palindex, symbol);
    triggerRef(pattern);
  });

  async function setPaletteItemThread(palindex: number, thread: BrandPaletteItem) {
    if (pattern.value.isNil) return;
    await editor.setPaletteItemThread(pattern.value.id, SetThreadData.serialize({ palindex, thread }));
    MetricsService.capturePaletteItemThreadReplaced(thread);
  }
  events.on("palette:set_thread", ({ palindex, palitem }) => {
    pattern.value.setPaletteItemThread(palindex, palitem);
    triggerRef(pattern);
  });

  /** Merges the palette item `from` into `into`: stitches of `from` get the color of `into`, `from` is removed. */
  async function mergePaletteItems(from: number, into: number) {
    if (pattern.value.isNil) return;
    await editor.mergePaletteItems(pattern.value.id, from, into);
  }

  async function addLayer() {
    if (pattern.value.isNil) return;
    await editor.addLayer(pattern.value.id);
    MetricsService.captureLayerAdded();
  }
  async function removeLayer(layerIndex: number) {
    if (pattern.value.isNil) return;
    await editor.removeLayer(pattern.value.id, layerIndex);
    MetricsService.captureLayerRemoved();
  }
  async function renameLayer(layerIndex: number, name: string) {
    if (pattern.value.isNil) return;
    await editor.renameLayer(pattern.value.id, layerIndex, name);
    MetricsService.captureLayerRenamed();
  }
  async function updateLayerVisibility(layerIndex: number, visibility: LayerVisibility) {
    if (pattern.value.isNil) return;
    await editor.updateLayerVisibility(pattern.value.id, layerIndex, LayerVisibility.serialize(visibility));
    MetricsService.captureLayerVisibilityUpdated(visibility);
  }
  async function moveLayer(oldPosition: number, newPosition: number) {
    if (pattern.value.isNil) return;
    await editor.moveLayer(pattern.value.id, oldPosition, newPosition);
    MetricsService.captureLayerMoved();
  }
  /** Merges layers into the bottom one of them, which becomes the selected layer. */
  async function mergeLayers(layerIndexes: number[]) {
    if (pattern.value.isNil || layerIndexes.length < 2) return;
    const base = [...pattern.value.layers.positions].reverse().find((index) => layerIndexes.includes(index))!;
    await editor.mergeLayers(pattern.value.id, new Uint32Array(layerIndexes));
    // The layers with lower indexes merged into it are gone.
    editorStateStore.selectedLayerIndex = base - layerIndexes.filter((index) => index < base).length;
    MetricsService.captureLayersMerged();
  }
  // Layers are also added and removed by undo and redo, so the selected layer is kept up to date here.
  events.on("layers:add", ({ index, layer }) => {
    const appended = index === pattern.value.layers.length;
    pattern.value.insertLayer(index, layer);
    if (!appended && index <= editorStateStore.selectedLayerIndex) editorStateStore.selectedLayerIndex++;
    triggerRef(pattern);
  });
  events.on("layers:remove", (layerIndex) => {
    pattern.value.removeLayer(layerIndex);
    const selected = editorStateStore.selectedLayerIndex;
    if (layerIndex < selected) editorStateStore.selectedLayerIndex--;
    else if (layerIndex === selected) editorStateStore.selectedLayerIndex = pattern.value.layers.positions[0] ?? 0;
    triggerRef(pattern);
  });
  events.on("layers:rename", ({ layerIndex, name }) => {
    const layer = pattern.value.layers.get(layerIndex);
    if (layer) layer.name = name;
    triggerRef(pattern);
  });
  events.on("layers:update_visibility", ({ layerIndex, visibility }) => {
    pattern.value.updateLayerVisibility(layerIndex, visibility);
    triggerRef(pattern);
  });
  events.on("layers:move", (positions) => {
    pattern.value.moveLayer(positions);
    triggerRef(pattern);
  });

  async function addStitch(layerIndex: number, stitch: Stitch) {
    if (pattern.value.isNil) return;

    await editor.addStitch(pattern.value.id, layerIndex, serializeStitch(stitch));

    MetricsService.captureStitchAdded(stitch.kind);
  }
  async function removeStitch(layerIndex: number, stitch: Stitch) {
    if (pattern.value.isNil) return;

    await editor.removeStitch(pattern.value.id, layerIndex, serializeStitch(stitch));

    MetricsService.captureStitchRemoved(stitch.kind);
  }
  async function removeStitchAt(layerIndex: number, x: number, y: number) {
    if (pattern.value.isNil) return;
    await editor.removeStitchAt(pattern.value.id, layerIndex, x, y);
  }
  /**
   * Removes and adds many stitches of a layer in a single history step (used by the selection actions).
   * The stitches are removed first, then added, replacing anything they conflict with.
   */
  async function replaceStitches(layerIndex: number, remove: Stitch[], add: Stitch[]) {
    if (pattern.value.isNil || (!remove.length && !add.length)) return;
    await editor.replaceStitches(pattern.value.id, layerIndex, serializeStitches(remove), serializeStitches(add));
  }
  events.on("stitches:add", ({ layerIndex, stitches }) => {
    // The layers panel lists only the used stitch types, so it's updated when a layer gets its first stitch of a type.
    const layer = pattern.value.layers.get(layerIndex);
    const typesChanged = [...new Set(stitches.map((s) => s.kind))].some((kind) => !layer?.hasStitchKind(kind));
    pattern.value.addStitches(layerIndex, stitches);
    if (typesChanged) triggerRef(pattern);
  });
  events.on("stitches:remove", ({ layerIndex, stitches }) => {
    pattern.value.removeStitches(layerIndex, stitches);
    // The same as above, but for the last stitch of a type.
    const layer = pattern.value.layers.get(layerIndex);
    if ([...new Set(stitches.map((s) => s.kind))].some((kind) => !layer?.hasStitchKind(kind))) triggerRef(pattern);
  });

  async function updateDisplaySettings(settings: DisplaySettings) {
    if (pattern.value.isNil) return;
    await editor.updateDisplaySettings(pattern.value.id, DisplaySettings.serialize(settings));
    MetricsService.captureDisplaySettingsUpdated(settings);
  }
  events.on("display:update", (settings) => {
    pattern.value.displaySettings = settings;
    triggerRef(pattern);
  });

  async function setDisplayMode(mode: DisplayMode | undefined) {
    if (pattern.value.isNil) return;
    if (mode === undefined || mode === pattern.value.displayMode) {
      pattern.value.displayMode = mode;
      return triggerRef(pattern);
    }
    return await updateDisplaySettings(new DisplaySettings({ ...pattern.value.displaySettings, displayMode: mode }));
  }

  async function showSymbols(value: boolean) {
    if (pattern.value.isNil) return;
    return await updateDisplaySettings(new DisplaySettings({ ...pattern.value.displaySettings, showSymbols: value }));
  }

  async function showGrid(value: boolean) {
    if (pattern.value.isNil) return;
    return await updateDisplaySettings(new DisplaySettings({ ...pattern.value.displaySettings, showGrid: value }));
  }

  async function showRulers(value: boolean) {
    if (pattern.value.isNil) return;
    return await updateDisplaySettings(new DisplaySettings({ ...pattern.value.displaySettings, showRulers: value }));
  }

  /** The pattern whose PDF is being updated: events don't tell it, and it may be not the active one. */
  let pdfTarget: Pattern | undefined;
  async function updatePatternPdf(pdf: PatternPdf, target = pattern.value) {
    if (target.isNil) return;
    pdfTarget = target;
    try {
      await editor.updatePatternPdf(target.id, PatternPdf.serialize(pdf));
    } finally {
      pdfTarget = undefined;
    }
    MetricsService.capturePatternPdfUpdated();
  }
  events.on("pattern-pdf:update", (pdf) => {
    (pdfTarget ?? pattern.value).pdf = pdf;
  });

  /**
   * Stores the publishing metadata (and the QR code image) as PDF assets inside the pattern file.
   * Nothing is changed (and no history entry is added) when nothing differs.
   */
  async function updatePatternMeta(meta: PatternMeta, images?: PatternImageChanges) {
    if (pattern.value.isNil) return;
    images ??= {};
    const { pdf } = pattern.value;
    const files = withPatternMeta(withPatternImages(pdf.files, images), meta);
    const sameMeta = isEqual(readPatternMeta(pdf.files), readPatternMeta(files));
    const sameImages = Object.values(images).every((change) => change.action === "keep");
    if (sameMeta && sameImages) return;
    await updatePatternPdf(new PatternPdf({ ...pdf, files }));
  }

  /** Undoes the last step. By default, crosses are undone one by one and everything else as a whole. */
  async function undo(options?: { single?: boolean }) {
    if (pattern.value.isNil) return;
    const { id } = pattern.value;
    await editor.undo(id, options?.single ?? editor.undoesStroke(id));
  }

  /** Redoes the last undone step, in the same way as `undo`. */
  async function redo(options?: { single?: boolean }) {
    if (pattern.value.isNil) return;
    const { id } = pattern.value;
    await editor.redo(id, options?.single ?? editor.redoesStroke(id));
  }

  /** Whether the last stroke is undone only partly. */
  function isStrokeSplit() {
    return !pattern.value.isNil && editor.isTransactionSplit(pattern.value.id);
  }

  /** The number of steps which can be undone. */
  function undoDepth() {
    return pattern.value.isNil ? 0 : editor.undoDepth(pattern.value.id);
  }

  async function startTransaction() {
    if (pattern.value.isNil) return;
    await editor.startTransaction(pattern.value.id);
  }

  async function endTransaction() {
    if (pattern.value.isNil) return;
    await editor.endTransaction(pattern.value.id);
  }

  return {
    pattern,
    setPattern,
    setReferenceImage,
    removeReferenceImage,
    updateReferenceImageSettings,
    updatePatternInfo,
    updateFabric,
    cropFabricToStitches,
    updateGrid,
    updateGuides,
    addLayer,
    removeLayer,
    mergeLayers,
    renameLayer,
    updateLayerVisibility,
    moveLayer,
    addPaletteItem,
    removePaletteItem,
    updatePaletteDisplaySettings,
    sortPaletteBy,
    reorderPaletteItems,
    setPaletteItemSymbol,
    setPaletteItemThread,
    mergePaletteItems,
    addStitch,
    removeStitch,
    removeStitchAt,
    replaceStitches,
    updateDisplaySettings,
    setDisplayMode,
    showSymbols,
    showGrid,
    showRulers,
    updatePatternPdf,
    updatePatternMeta,
    undo,
    redo,
    isStrokeSplit,
    undoDepth,
    startTransaction,
    endTransaction,
  };
});
