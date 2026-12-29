import { useToast } from "@embroiderly/ui";

import { defineStore } from "pinia";
import { computed, shallowRef } from "vue";

import { useEditor } from "~/composables/useEditor.ts";
import { useI18n } from "~/composables/useI18n.ts";
import { usePaletteTransfer } from "~/composables/usePaletteTransfer.ts";
import { FullStitch, FullStitchKind, PaletteItem } from "~/lib/pattern/";
import type { BrandPaletteItem, Layer, Pattern, Stitch } from "~/lib/pattern/";
import {
  copySelection,
  fitFragment,
  flipFragment,
  rotateFragment,
  deleteSelection,
  emptyCellsMask,
  fillSelection,
  magicWandMask,
  recolorSelection,
  selectedFullStitches,
  flipSelection,
  isStitchSelected,
  placeFragment,
  rotateMask,
  rotateSelection,
  SelectionHistory,
  SelectionMask,
} from "~/lib/selection/";
import type { LayerChanges, SelectionFragment, SelectionHistoryEntry } from "~/lib/selection/";
import { tools } from "~/lib/tools/";
import type { PatternEditorTool } from "~/lib/tools/";

import { useEditorStateStore } from "./useEditorStateStore.ts";
import { usePatternStore } from "./usePatternStore.ts";

/** What is selected in a pattern. */
interface SelectionSnapshot {
  mask?: SelectionMask;
  floating?: FloatingFragment;
}

/** The fragment in the clipboard and the colors of its crosses (to find or add them in the target palette). */
interface Clipboard {
  fragment: SelectionFragment;
  palette: Map<number, PaletteItem>;
  /** The pattern it was copied from. */
  patternId: string;
  /** The layer it was copied from. */
  layer?: Layer;
}

/**
 * A fragment floating over a pattern: pasted or lifted by a move, but not placed yet.
 * It can be moved, flipped and rotated freely; it replaces the crosses under it only when it's placed
 * (the selection is dropped or replaced, or another action needs the pattern).
 */
export interface FloatingFragment {
  patternId: string;
  /** The fragment; its `origin` is the current top-left corner (it may be partly outside the pattern). */
  fragment: SelectionFragment;
  /** The colors of the fragment's crosses by their palette index in the source pattern. */
  palette: Map<number, PaletteItem>;
}

/** New threads for the crosses of one layer. */
export interface ThreadChange {
  layerIndex: number;
  /** The cells to change. All cells if omitted. */
  mask?: SelectionMask;
  /** The new threads by the current palette index. */
  threads: ReadonlyMap<number, BrandPaletteItem>;
}

/** A change of the active pattern which is only shown on the canvas, until it's applied or canceled. */
export interface PendingChange {
  /** Ends the preview. Returns the change to apply, if there is any. */
  take: () => ThreadChange | undefined;
  /** Is called when the change returned by `take` is applied. */
  applied: () => void;
  /** Drops the change. Returns `false` if there is nothing to drop. */
  cancel: () => boolean;
}

/** How far a fragment pasted into its own layer is shifted from the original, so the paste is visible. */
const PASTE_OFFSET = 2;

/**
 * Holds the selected cells of every open pattern and runs the actions on the selection of the active pattern.
 *
 * Every action on the selection is undone in one step (`Ctrl+Z`) together with its crosses,
 * so the outline is always where it was before the action (see `SelectionHistory`).
 */
export const useSelectionStore = defineStore("embroiderly-selection", () => {
  const patternStore = usePatternStore();
  const editorStateStore = useEditorStateStore();
  const { events } = useEditor();
  const { ensurePaletteItem } = usePaletteTransfer();
  const { fluent } = useI18n();
  const toast = useToast();

  const selections = shallowRef(new Map<string, SelectionMask>());
  const histories = new Map<string, SelectionHistory<SelectionSnapshot>>();
  /** Whether a pattern step is being undone or redone. */
  let replaying = false;
  const clipboard = shallowRef<Clipboard>();
  const floating = shallowRef<FloatingFragment>();
  let pendingChange: PendingChange | undefined;
  /** The selection tool used last, to return to it from the move tool. */
  const lastSelectionTool = shallowRef<PatternEditorTool>(tools.SelectRectangle);

  /** Returns the floating fragment of a pattern. */
  function floatingOf(pattern: Pattern) {
    return !pattern.isNil && floating.value?.patternId === pattern.id ? floating.value : undefined;
  }

  /** The mask of a floating fragment's cells inside the pattern. */
  function floatingMask(f: FloatingFragment) {
    const { width, height } = patternStore.pattern.fabric;
    return placeFragment(f.fragment, width, height, () => undefined).mask;
  }

  /** Updates the floating fragment of the active pattern and selects its cells. */
  function setFloating(f: FloatingFragment) {
    floating.value = f;
    set(f.patternId, floatingMask(f));
  }

  /** What is selected in a pattern now. */
  function snapshot(patternId: string): SelectionSnapshot {
    return {
      mask: selections.value.get(patternId),
      floating: floating.value?.patternId === patternId ? floating.value : undefined,
    };
  }

  function restore(patternId: string, state: SelectionSnapshot) {
    set(patternId, state.mask);
    if (state.floating || floating.value?.patternId === patternId) floating.value = state.floating;
  }

  function historyOf(patternId: string) {
    let history = histories.get(patternId);
    if (!history) histories.set(patternId, (history = new SelectionHistory()));
    return history;
  }

  let queue: Promise<unknown> = Promise.resolve();
  /** Runs actions one after another, so quick key presses don't mix up their steps. */
  function enqueue(job: () => Promise<void> | void): Promise<void> {
    const result = queue.then(job);
    queue = result.catch(() => {});
    return result;
  }

  /**
   * Runs an action on the active pattern and remembers how it changed the selection.
   * The action must not call other recorded actions.
   */
  function perform(action: () => Promise<void> | void, { mergeable = false } = {}) {
    return enqueue(async () => {
      const { id, isNil } = patternStore.pattern;
      if (isNil) return;
      const before = snapshot(id);
      const from = patternStore.undoDepth();
      try {
        await applyPending(pendingChange?.take());
        await action();
      } finally {
        record(id, { before, after: snapshot(id), from, to: patternStore.undoDepth(), mergeable });
      }
    });
  }

  function record(patternId: string, entry: SelectionHistoryEntry<SelectionSnapshot>) {
    const { before, after } = entry;
    // Such a step belongs only to the pattern.
    if (before.mask === after.mask && before.floating === after.floating) return;
    historyOf(patternId).push(entry);
  }

  /** Adds the crosses of a fragment to the active pattern, replacing the ones under it (one undo step). */
  async function place(f: FloatingFragment) {
    const target = targetLayers()[0];
    if (!target) return;

    const { width, height } = patternStore.pattern.fabric;
    await apply([], async () => {
      const mapping = new Map<number, number>();
      for (const [palindex, item] of f.palette) {
        const mapped = await ensurePaletteItem(item);
        if (mapped !== undefined) mapping.set(palindex, mapped);
      }
      const { add } = placeFragment(f.fragment, width, height, (palindex) => mapping.get(palindex));
      if (add.length) await patternStore.replaceStitches(target.layerIndex, [], add);
    });
  }

  /**
   * Registers the change shown on the canvas but not applied yet (see `useColorCorrectionStore`).
   * Like a floating fragment, it's applied when the selection is dropped or replaced, or another action needs the pattern.
   */
  function setPendingChange(change: PendingChange) {
    pendingChange = change;
  }

  /** Applies the change shown on the canvas, if any (one undo step). */
  function commitPending() {
    return perform(() => {});
  }

  async function applyPending(change: ThreadChange | undefined) {
    if (!change) return;
    try {
      const { layerIndex, mask, threads } = change;
      const pattern = patternStore.pattern;
      const layer = pattern.layers.get(layerIndex);
      if (!layer) return;
      const { width, height } = pattern.fabric;
      const stitches = selectedFullStitches(layer, mask ?? SelectionMask.all(width, height)).filter((s) =>
        threads.has(s.palindex),
      );
      if (!stitches.length) return;

      await apply([], async () => {
        const mapping = new Map<number, number>();
        for (const palindex of new Set(stitches.map((s) => s.palindex))) {
          const thread = threads.get(palindex)!;
          const index = pattern.palette.items.findIndex((item) => item === thread);
          const mapped = index === -1 ? await ensurePaletteItem(toPaletteItem(thread)) : index;
          if (mapped !== undefined) mapping.set(palindex, mapped);
        }
        const add = stitches.flatMap(({ x, y, kind, palindex }) => {
          const mapped = mapping.get(palindex);
          return mapped === undefined ? [] : [new FullStitch({ x, y, kind, palindex: mapped })];
        });
        await patternStore.replaceStitches(layerIndex, [], add);
      });
    } finally {
      pendingChange?.applied();
    }
  }

  /** Places the floating fragment of the active pattern, if any. */
  async function dropFloating() {
    const f = floatingOf(patternStore.pattern);
    if (!f) return;
    floating.value = undefined;
    await place(f);
  }

  /** Places the floating fragment of the active pattern, replacing the crosses under it (one undo step). */
  function placeFloating() {
    return perform(dropFloating);
  }

  /** Returns the floating fragment of the active pattern, lifting the selected crosses into one if there is none. */
  async function liftSelection(): Promise<FloatingFragment | undefined> {
    const existing = floatingOf(patternStore.pattern);
    if (existing) return existing;

    const mask = active.value;
    const target = targetLayers()[0];
    if (!mask || !target) return undefined;
    const fragment = copySelection(target.layer, mask);
    if (!fragment) return undefined;

    const palette = paletteOf(fragment);
    await apply(changesOfTargetLayers((layer) => deleteSelection(layer, mask)));
    return { patternId: patternStore.pattern.id, fragment, palette };
  }

  /** The palette items of the fragment's crosses in the active pattern. */
  function paletteOf(fragment: SelectionFragment) {
    const palette = new Map<number, PaletteItem>();
    for (const { palindex } of fragment.stitches) {
      const item = patternStore.pattern.palette.get(palindex);
      if (item) palette.set(palindex, item);
    }
    return palette;
  }

  events.on("app:pattern-changed", (patternId) => {
    if (!replaying) histories.get(patternId)?.patternChanged();
  });

  /** Returns the selection of a pattern, if it matches the pattern's size (it's dropped when the fabric is resized). */
  function get(pattern: Pattern): SelectionMask | undefined {
    if (pattern.isNil) return undefined;
    const mask = selections.value.get(pattern.id);
    if (!mask || mask.width !== pattern.fabric.width || mask.height !== pattern.fabric.height) return undefined;
    return mask;
  }

  function set(patternId: string, mask: SelectionMask | undefined) {
    const next = new Map(selections.value);
    if (mask && !mask.isEmpty) next.set(patternId, mask);
    else next.delete(patternId);
    selections.value = next;
  }

  /** The selection of the active pattern. */
  const active = computed(() => get(patternStore.pattern));
  const hasSelection = computed(() => active.value !== undefined);

  /**
   * Replaces the selection of the active pattern. The floating fragment is placed where it is.
   * The selection changes right away; the returned promise waits until the fragment is placed.
   * @param refine Whether the current selection is only corrected, so the change shown in it isn't applied yet.
   * @param mergeable Whether a row of such changes is undone in one step.
   */
  async function setActive(mask: SelectionMask | undefined, { refine = false, mergeable = false } = {}) {
    const pattern = patternStore.pattern;
    if (pattern.isNil) return;
    const f = floatingOf(pattern);
    const previous = get(pattern);
    if (!f && (previous === mask || (!previous && (!mask || mask.isEmpty)))) return;

    // Without a selection, the change is shown in the whole layer, and a selection made then only narrows it.
    const change = refine || !previous ? undefined : pendingChange?.take();
    const before = snapshot(pattern.id);
    if (f) floating.value = undefined;
    set(pattern.id, mask);
    const after = snapshot(pattern.id);

    await enqueue(async () => {
      const from = patternStore.undoDepth();
      await applyPending(change);
      if (f) await place(f);
      record(pattern.id, { before, after, from, to: patternStore.undoDepth(), mergeable });
    });
  }

  /** Undoes or redoes the last pattern step. */
  async function replayPattern(replay: () => Promise<void>) {
    replaying = true;
    try {
      await replay();
    } finally {
      replaying = false;
    }
  }

  /** The stroke which the last undo or redo has split, to finish it when the shortcut is held. */
  let splitStroke: { id: string; by: "undo" | "redo" } | undefined;

  /** Undoes or redoes the rest of the stroke, if the last cross of it was just undone or redone. */
  function finishStroke(by: "undo" | "redo") {
    return enqueue(async () => {
      const split = splitStroke;
      if (split?.by !== by || split.id !== patternStore.pattern.id || !patternStore.isStrokeSplit()) return;
      splitStroke = undefined;
      await replayPattern(() => patternStore[by]({ single: false }));
    });
  }

  /** Undoes the last action: a change of the selection, of the pattern, or of both. */
  function undo() {
    // A change which isn't applied yet is the last action.
    if (pendingChange?.cancel()) {
      splitStroke = undefined;
      return Promise.resolve();
    }
    return enqueue(async () => {
      splitStroke = undefined;
      const { id, isNil } = patternStore.pattern;
      if (isNil) return;
      const history = historyOf(id);
      const entry = history.nextUndo(patternStore.undoDepth());
      if (!entry || entry.from !== entry.to) await replayPattern(() => patternStore.undo());
      if (!entry) {
        if (patternStore.isStrokeSplit()) splitStroke = { id, by: "undo" };
        return;
      }
      history.undone(entry);
      restore(id, entry.before);
    });
  }

  /** Redoes the last undone action. */
  function redo() {
    return enqueue(async () => {
      splitStroke = undefined;
      const { id, isNil } = patternStore.pattern;
      if (isNil) return;
      const history = historyOf(id);
      const depth = patternStore.undoDepth();
      // The undo depth doesn't change until the whole stroke is undone, and the rest of it goes before any other step.
      const isStrokeSplit = patternStore.isStrokeSplit();
      const entry = isStrokeSplit ? undefined : history.nextRedo(depth);
      if (!entry && !isStrokeSplit && !history.canRedoPattern(depth)) return;
      if (!entry || entry.from !== entry.to) await replayPattern(() => patternStore.redo());
      if (!entry) {
        if (patternStore.isStrokeSplit()) splitStroke = { id, by: "redo" };
        return;
      }
      history.redone(entry);
      restore(id, entry.after);
    });
  }

  /** Merges layers into the bottom one of them. Stitches covered by upper layers are lost, which is told to the user. */
  async function mergeLayers(layers: Layer[]) {
    const { pattern } = patternStore;
    const countStitches = () =>
      pattern.layers.items.reduce(
        (sum, l) => sum + l.fullstitches.length + l.partstitches.length + l.linestitches.length + l.nodestitches.length,
        0,
      );

    await placeFloating();
    const before = countStitches();
    await patternStore.mergeLayers(layers.map((layer) => layer.index));
    const count = before - countStitches();
    if (count > 0) notify("layers-merged", fluent.$t("canvas-layers-merge-covered", { count }), "info");
  }

  /** Merges a layer into the one below it. */
  async function mergeLayerDown(layerIndex: number) {
    const layers = patternStore.pattern.layers.itemsInVisualOrder;
    const position = layers.findIndex((layer) => layer.index === layerIndex);
    const pair = layers.slice(position, position + 2);
    if (position === -1 || pair.length < 2) return;

    const hidden = pair.find((layer) => !layer.visible);
    if (hidden) return notify("layer-hidden", fluent.$t("canvas-layers-hidden", { name: layerName(hidden) }));
    await mergeLayers(pair);
  }

  /** Merges all visible layers, leaving the hidden ones as they are. */
  async function mergeVisibleLayers() {
    const layers = patternStore.pattern.layers.itemsInVisualOrder.filter((layer) => layer.visible);
    if (layers.length > 1) await mergeLayers(layers);
  }

  function selectAll() {
    const { fabric, isNil } = patternStore.pattern;
    if (!isNil) void setActive(SelectionMask.all(fabric.width, fabric.height));
  }

  function clear() {
    return setActive(undefined);
  }

  function invert() {
    const { fabric, isNil } = patternStore.pattern;
    if (isNil) return;
    void setActive((active.value ?? new SelectionMask(fabric.width, fabric.height)).invert());
  }

  /**
   * The layers the selection actions are applied to.
   * Only the active layer for now; applying to several layers is a matter of returning more of them.
   */
  function targetLayers() {
    const layer = patternStore.pattern.layers.get(editorStateStore.selectedLayerIndex);
    return layer ? [{ layer, layerIndex: editorStateStore.selectedLayerIndex }] : [];
  }

  function layerName({ name, index }: Layer) {
    return name || fluent.$t("canvas-layers-placeholder", { index: index + 1 });
  }

  /** Shows a message about layers. Repeated clicks update the same message instead of piling them up. */
  function notify(id: string, title: string, color: "warning" | "info" = "warning") {
    toast.toasts.value = toast.toasts.value.filter((shown) => shown.id !== id);
    toast.add({ id, title, color, duration: 5000 });
  }

  /**
   * Checks that the active layer can be edited: the changes of a hidden one would not be seen.
   * If it's hidden, explains why nothing happens.
   */
  function ensureLayerVisible() {
    const layer = patternStore.pattern.layers.get(editorStateStore.selectedLayerIndex);
    if (!layer || layer.visible) return true;
    notify("layer-hidden", fluent.$t("canvas-layers-hidden", { name: layerName(layer) }));
    return false;
  }

  /**
   * Checks that a stitch may be drawn or erased: with a selection, only inside it.
   * @param target The stitch, or the point where stitches are erased.
   */
  function allowsEditing(target: Stitch | { x: number; y: number }) {
    const mask = active.value;
    if (!mask) return true;
    // The point is raw, so it's never on the border of cells.
    if ("palindex" in target) return isStitchSelected(mask, target);
    return mask.has(Math.floor(target.x), Math.floor(target.y));
  }

  /** Explains why nothing is drawn outside the selection. */
  function notifyOutsideSelection() {
    notify("outside-selection", fluent.$t("selection-outside"), "info");
  }

  /** Whether the crosses of the selection can be changed. A floating fragment isn't a part of any layer yet. */
  function canEditSelection() {
    return floatingOf(patternStore.pattern) !== undefined || ensureLayerVisible();
  }

  /** Runs an operation for every target layer. */
  function changesOfTargetLayers(operation: (layer: Layer) => Omit<LayerChanges, "layerIndex">): LayerChanges[] {
    return targetLayers().map(({ layer, layerIndex }) => {
      const { remove, add } = operation(layer);
      return { layerIndex, remove, add };
    });
  }

  /**
   * Applies the changes in one history step.
   * @param before Other changes (e.g. adding palette items) to put into the same step.
   */
  async function apply(changes: LayerChanges[], before?: () => Promise<void>) {
    const effective = changes.filter((c) => c.remove.length || c.add.length);
    if (!effective.length && !before) return;
    // Several changes must still be undone in one step.
    const transaction = effective.length > 1 || before !== undefined;
    if (transaction) await patternStore.startTransaction();
    try {
      await before?.();
      for (const { layerIndex, remove, add } of effective) {
        await patternStore.replaceStitches(layerIndex, remove, add);
      }
    } finally {
      if (transaction) await patternStore.endTransaction();
    }
  }

  /** Deletes the selected crosses; the selection stays, unless they were floating. */
  async function deleteCrosses() {
    const mask = active.value;
    if (!mask) return;
    if (floatingOf(patternStore.pattern)) {
      // A pasted fragment is just dropped; the crosses of a lifted one are already removed.
      restore(patternStore.pattern.id, {});
      return;
    }
    if (!ensureLayerVisible()) return;
    await apply(changesOfTargetLayers((layer) => deleteSelection(layer, mask)));
  }

  function deleteSelected() {
    return perform(deleteCrosses);
  }

  function flip(direction: "horizontal" | "vertical") {
    return perform(async () => {
      const mask = active.value;
      if (!mask) return;
      const f = floatingOf(patternStore.pattern);
      if (f) return setFloating({ ...f, fragment: flipFragment(f.fragment, direction) });
      if (!ensureLayerVisible()) return;
      await apply(changesOfTargetLayers((layer) => flipSelection(layer, mask, direction)));
      // The selection follows the mirrored crosses.
      set(patternStore.pattern.id, mask.flip(direction));
    });
  }

  /** Rotates the selection by 90° clockwise. */
  function rotate() {
    return perform(async () => {
      const mask = active.value;
      if (!mask) return;
      const f = floatingOf(patternStore.pattern);
      if (f) return setFloating({ ...f, fragment: rotateFragment(f.fragment) });
      if (!ensureLayerVisible()) return;
      await apply(changesOfTargetLayers((layer) => rotateSelection(layer, mask)));
      set(patternStore.pattern.id, rotateMask(mask));
    });
  }

  /**
   * Moves the selected crosses by the given number of cells.
   * They float over the pattern (lifted from it on the first move) and replace the crosses under them only when placed.
   * @param nudge Whether it's a small move with the arrow keys: a row of them is undone in one step.
   */
  function move(dx: number, dy: number, { nudge = false } = {}) {
    return perform(
      async () => {
        if ((dx === 0 && dy === 0) || !canEditSelection()) return;
        const f = await liftSelection();
        if (!f) return;
        const { x, y } = f.fragment.origin;
        setFloating({ ...f, fragment: { ...f.fragment, origin: { x: x + dx, y: y + dy } } });
      },
      { mergeable: nudge },
    );
  }

  /** Fills the selection with the selected palette color. */
  async function fill() {
    const palindex = editorStateStore.selectedPaletteItemIndex;
    if (!active.value || palindex === undefined || !ensureLayerVisible()) return;
    await placeFloating();
    await perform(async () => {
      const mask = active.value;
      if (mask) await apply(changesOfTargetLayers((layer) => fillSelection(layer, mask, palindex)));
    });
  }

  /**
   * Changes the color of the crosses at the given cell to the selected palette color (the bucket tool).
   * Inside the selection it recolors all selected crosses, or fills the whole selection if the clicked cell is empty.
   * Outside of it, it recolors the crosses of the clicked color, or fills the empty area around the clicked cell.
   * @param wholeColor Whether to change all crosses of the clicked color (or all empty cells), not only the connected ones.
   */
  async function recolorAt(x: number, y: number, wholeColor: boolean) {
    const { width, height } = patternStore.pattern.fabric;
    const palindex = editorStateStore.selectedPaletteItemIndex;
    if (palindex === undefined || x < 0 || y < 0 || x >= width || y >= height || !ensureLayerVisible()) return;

    const selected = active.value?.has(x, y) ? active.value : undefined;
    await placeFloating();
    await perform(() =>
      apply(
        changesOfTargetLayers((layer) => {
          const isEmpty = !layer.fullstitches.some((s) => s.kind === FullStitchKind.Full && s.x === x && s.y === y);
          if (isEmpty) {
            const area = selected ?? emptyCellsMask(layer, width, height, x, y, !wholeColor);
            return fillSelection(layer, area, palindex);
          }
          const crosses = selected ?? magicWandMask([layer], width, height, x, y, !wholeColor);
          return recolorSelection(layer, crosses, palindex);
        }),
      ),
    );
  }

  /** Copies the selection of the active layer into the app's clipboard (not the system one). */
  function copy() {
    return perform(() => void copyCrosses());
  }

  function copyCrosses() {
    const pattern = patternStore.pattern;
    const f = floatingOf(pattern);
    if (f) {
      clipboard.value = { fragment: f.fragment, palette: f.palette, patternId: pattern.id };
      return true;
    }

    const mask = active.value;
    const target = targetLayers()[0];
    if (!mask || !target) return false;
    const fragment = copySelection(target.layer, mask);
    if (!fragment) return false;
    if (!fragment.stitches.length) {
      // The selected crosses may be on another layer. The clipboard is kept.
      notify("layer-nothing-selected", fluent.$t("canvas-layers-nothing-selected", { name: layerName(target.layer) }));
      return false;
    }
    clipboard.value = { fragment, palette: paletteOf(fragment), patternId: pattern.id, layer: target.layer };
    return true;
  }

  function cut() {
    return perform(async () => {
      if (!canEditSelection() || !copyCrosses()) return;
      await deleteCrosses();
      set(patternStore.pattern.id, undefined);
    });
  }

  /**
   * Pastes the clipboard into the active pattern as a floating fragment (see `FloatingFragment`):
   * at the place it was copied from (shifted a bit in its own layer, so the paste is visible), kept inside the pattern.
   * Colors are matched by brand and number when it's placed; missing ones are added to the palette in the same undo step.
   */
  function paste() {
    return perform(async () => {
      const content = clipboard.value;
      const pattern = patternStore.pattern;
      if (!content || pattern.isNil || !ensureLayerVisible()) return;
      await dropFloating();

      const isSameLayer =
        content.patternId === pattern.id && (!content.layer || content.layer === targetLayers()[0]?.layer);
      const offset = isSameLayer ? PASTE_OFFSET : 0;
      const { origin } = content.fragment;
      const position = fitFragment(
        content.fragment,
        origin.x + offset,
        origin.y + offset,
        pattern.fabric.width,
        pattern.fabric.height,
      );
      setFloating({
        patternId: pattern.id,
        fragment: { ...content.fragment, origin: position },
        palette: content.palette,
      });
    });
  }

  const hasClipboard = computed(() => clipboard.value !== undefined);

  /** Remembers the selection tool used last and switches to the move tool, so the selection can be dragged right away. */
  function selectionMade(tool: PatternEditorTool) {
    lastSelectionTool.value = tool;
    if (active.value) editorStateStore.selectedTool = tools.Move;
  }

  return {
    get,
    floatingOf,
    placeFloating,
    mergeLayerDown,
    mergeVisibleLayers,
    ensureLayerVisible,
    allowsEditing,
    notifyOutsideSelection,
    setPendingChange,
    commitPending,
    lastSelectionTool,
    selectionMade,
    set,
    active,
    hasSelection,
    hasClipboard,
    setActive,
    undo,
    finishStroke,
    redo,
    selectAll,
    clear,
    invert,
    recolorAt,
    deleteSelected,
    flip,
    rotate,
    move,
    fill,
    copy,
    cut,
    paste,
  };
});

function toPaletteItem(thread: BrandPaletteItem) {
  return new PaletteItem(0, {
    brand: thread.brand,
    number: thread.number,
    name: thread.name,
    color: thread.hex.slice(1),
    blends: thread.blends ?? null,
    symbol: thread instanceof PaletteItem ? (thread.symbol ?? null) : null,
  });
}
