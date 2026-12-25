import { defineStore } from "pinia";
import { computed, shallowRef } from "vue";

import { useEditor } from "~/composables/useEditor.ts";
import { usePaletteTransfer } from "~/composables/usePaletteTransfer.ts";
import type { Layer, PaletteItem, Pattern } from "~/lib/pattern/";
import {
  copySelection,
  fitFragment,
  flipFragment,
  rotateFragment,
  deleteSelection,
  fillSelection,
  magicWandMask,
  recolorSelection,
  flipSelection,
  placeFragment,
  rotateMask,
  rotateSelection,
  SelectionMask,
  SelectionTransformHistory,
} from "~/lib/selection/";
import type { LayerChanges, SelectionFragment } from "~/lib/selection/";
import { tools } from "~/lib/tools/";
import type { PatternEditorTool } from "~/lib/tools/";

import { useEditorStateStore } from "./useEditorStateStore.ts";
import { usePatternStore } from "./usePatternStore.ts";

/** How many selection changes can be undone. */
const SELECTION_HISTORY_LIMIT = 50;

interface SelectionHistory {
  undo: (SelectionMask | undefined)[];
  redo: (SelectionMask | undefined)[];
}

/** The fragment in the clipboard and the colors of its crosses (to find or add them in the target palette). */
interface Clipboard {
  fragment: SelectionFragment;
  palette: Map<number, PaletteItem>;
  /** The pattern it was copied from. */
  patternId: string;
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
  /** Whether the fragment was lifted from this pattern (removing its crosses is a separate undo step). */
  lifted: boolean;
}

/** How far a fragment pasted into its own pattern is shifted from the original, so the paste is visible. */
const PASTE_OFFSET = 2;

/**
 * Holds the selected cells of every open pattern and runs the actions on the selection of the active pattern.
 *
 * Selection changes have their own short history: `Ctrl+Z` first undoes the selection changes made since the last
 * change of the pattern, then the pattern changes. Any pattern change (including its undo) drops that history.
 */
export const useSelectionStore = defineStore("embroiderly-selection", () => {
  const patternStore = usePatternStore();
  const editorStateStore = useEditorStateStore();
  const { events } = useEditor();
  const { ensurePaletteItem } = usePaletteTransfer();

  const selections = shallowRef(new Map<string, SelectionMask>());
  const histories = new Map<string, SelectionHistory>();
  /** Flips and rotations of the selections, undone and redone together with the pattern changes. */
  const transforms = new Map<string, SelectionTransformHistory>();
  /** The number of pattern undos and redos in progress. */
  let replaying = 0;
  /** Bumped on history changes, so `canUndo`/`canRedo` are recomputed. */
  const historyVersion = shallowRef(0);
  const clipboard = shallowRef<Clipboard>();
  const floating = shallowRef<FloatingFragment>();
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

  /** Places the floating fragment of the active pattern, replacing the crosses under it (one undo step). */
  async function placeFloating() {
    const f = floatingOf(patternStore.pattern);
    const target = targetLayers()[0];
    if (!f || !target) return;
    floating.value = undefined;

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

  /** Returns the floating fragment of the active pattern, lifting the selected crosses into one if there is none. */
  async function liftSelection(): Promise<FloatingFragment | undefined> {
    const existing = floatingOf(patternStore.pattern);
    if (existing) return existing;

    const mask = active.value;
    const target = targetLayers()[0];
    if (!mask || !target) return undefined;
    const fragment = copySelection(target.layer, mask);
    if (!fragment) return undefined;

    await apply(changesOfTargetLayers((layer) => deleteSelection(layer, mask)));
    const f: FloatingFragment = {
      patternId: patternStore.pattern.id,
      fragment,
      palette: paletteOf(fragment),
      lifted: true,
    };
    setFloating(f);
    return f;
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
    if (histories.delete(patternId)) historyVersion.value++;
    if (!replaying) transforms.get(patternId)?.dropRedo();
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
   * Replaces the selection of the active pattern.
   * @param record Whether the change can be undone (the user selected something), or it follows a pattern change.
   */
  function setActive(mask: SelectionMask | undefined, { record = true }: { record?: boolean } = {}) {
    const pattern = patternStore.pattern;
    if (pattern.isNil) return;
    // A new selection (or none) places the floating fragment where it is.
    if (record && floatingOf(pattern)) void placeFloating();
    const previous = get(pattern);
    if (previous === mask || (!previous && (!mask || mask.isEmpty))) return;

    if (record) {
      const history = histories.get(pattern.id) ?? { undo: [], redo: [] };
      history.undo.push(previous);
      if (history.undo.length > SELECTION_HISTORY_LIMIT) history.undo.shift();
      history.redo = [];
      histories.set(pattern.id, history);
      historyVersion.value++;
    }
    set(pattern.id, mask);
  }

  const canUndoSelection = computed(() => {
    void historyVersion.value;
    const pattern = patternStore.pattern;
    return !pattern.isNil && (histories.get(pattern.id)?.undo.length ?? 0) > 0;
  });

  /** Undoes or redoes the last pattern change; the selection flipped or rotated by it follows the crosses. */
  async function replayPattern(replay: () => Promise<void>) {
    const pattern = patternStore.pattern;
    const depth = patternStore.undoDepth();
    replaying++;
    try {
      await replay();
    } finally {
      replaying--;
    }
    if (patternStore.pattern.id !== pattern.id) return;
    const current = get(pattern);
    const mask = transforms.get(pattern.id)?.follow(current, depth, patternStore.undoDepth());
    if (mask && mask !== current) set(pattern.id, mask);
  }

  /** Applies the changes which flip or rotate the selected crosses, and makes the selection follow them. */
  async function transform(changes: LayerChanges[], before: SelectionMask, after: SelectionMask) {
    const { id } = patternStore.pattern;
    const depth = patternStore.undoDepth();
    await apply(changes);
    const newDepth = patternStore.undoDepth();
    // Without crosses only the selection changes, so it's an undo step of its own.
    setActive(after, { record: newDepth === depth });
    if (newDepth === depth) return;

    const history = transforms.get(id) ?? new SelectionTransformHistory();
    history.push({ before, after, depth: newDepth });
    transforms.set(id, history);
  }

  /** Undoes the last selection change if there is one since the last pattern change, otherwise the last pattern change. */
  async function undo() {
    const pattern = patternStore.pattern;
    if (pattern.isNil) return;
    // Undoing a floating fragment drops it; a lifted one goes back to its place.
    const f = floatingOf(pattern);
    if (f) {
      floating.value = undefined;
      set(pattern.id, undefined);
      if (f.lifted) await replayPattern(patternStore.undo);
      return;
    }
    const history = histories.get(pattern.id);
    if (history?.undo.length) {
      history.redo.push(get(pattern));
      set(pattern.id, history.undo.pop());
      historyVersion.value++;
      return;
    }
    await replayPattern(patternStore.undo);
  }

  /** Redoes the last undone selection change, otherwise the last undone pattern change. */
  async function redo() {
    const pattern = patternStore.pattern;
    if (pattern.isNil || floatingOf(pattern)) return;
    const history = histories.get(pattern.id);
    if (history?.redo.length) {
      history.undo.push(get(pattern));
      set(pattern.id, history.redo.pop());
      historyVersion.value++;
      return;
    }
    await replayPattern(patternStore.redo);
  }

  function selectAll() {
    const { fabric, isNil } = patternStore.pattern;
    if (!isNil) setActive(SelectionMask.all(fabric.width, fabric.height));
  }

  function clear() {
    setActive(undefined);
  }

  function invert() {
    const { fabric, isNil } = patternStore.pattern;
    if (isNil) return;
    setActive((active.value ?? new SelectionMask(fabric.width, fabric.height)).invert());
  }

  /**
   * The layers the selection actions are applied to.
   * Only the active layer for now; applying to several layers is a matter of returning more of them.
   */
  function targetLayers() {
    const layer = patternStore.pattern.layers.get(editorStateStore.selectedLayerIndex);
    return layer ? [{ layer, layerIndex: editorStateStore.selectedLayerIndex }] : [];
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

  async function deleteSelected() {
    const mask = active.value;
    if (!mask) return;
    if (floatingOf(patternStore.pattern)) {
      // A pasted fragment is just dropped; the crosses of a lifted one are already removed.
      floating.value = undefined;
      set(patternStore.pattern.id, undefined);
      return;
    }
    await apply(changesOfTargetLayers((layer) => deleteSelection(layer, mask)));
  }

  async function flip(direction: "horizontal" | "vertical") {
    const mask = active.value;
    if (!mask) return;
    const f = floatingOf(patternStore.pattern);
    if (f) return setFloating({ ...f, fragment: flipFragment(f.fragment, direction) });
    const changes = changesOfTargetLayers((layer) => flipSelection(layer, mask, direction));
    await transform(changes, mask, mask.flip(direction));
  }

  /** Rotates the selection by 90° clockwise. */
  async function rotate() {
    const mask = active.value;
    if (!mask) return;
    const f = floatingOf(patternStore.pattern);
    if (f) return setFloating({ ...f, fragment: rotateFragment(f.fragment) });
    await transform(
      changesOfTargetLayers((layer) => rotateSelection(layer, mask)),
      mask,
      rotateMask(mask),
    );
  }

  /**
   * Moves the selected crosses by the given number of cells.
   * They float over the pattern (lifted from it on the first move) and replace the crosses under them only when placed.
   */
  async function move(dx: number, dy: number) {
    if (dx === 0 && dy === 0) return;
    const f = await liftSelection();
    if (!f) return;
    const { x, y } = f.fragment.origin;
    setFloating({ ...f, fragment: { ...f.fragment, origin: { x: x + dx, y: y + dy } } });
  }

  /** Fills the selection with the selected palette color. */
  async function fill() {
    const mask = active.value;
    const palindex = editorStateStore.selectedPaletteItemIndex;
    if (!mask || palindex === undefined) return;
    await placeFloating();
    await apply(changesOfTargetLayers((layer) => fillSelection(layer, mask, palindex)));
  }

  /**
   * Changes the color of the crosses at the given cell to the selected palette color (the bucket tool).
   * Inside the selection it recolors all selected crosses, otherwise the crosses of the clicked color.
   * @param wholeColor Whether to recolor all crosses of the clicked color, not only the connected ones.
   */
  async function recolorAt(x: number, y: number, wholeColor: boolean) {
    const { width, height } = patternStore.pattern.fabric;
    const palindex = editorStateStore.selectedPaletteItemIndex;
    if (palindex === undefined || x < 0 || y < 0 || x >= width || y >= height) return;

    const selected = active.value?.has(x, y) ? active.value : undefined;
    await placeFloating();
    await apply(
      changesOfTargetLayers((layer) =>
        recolorSelection(layer, selected ?? magicWandMask([layer], width, height, x, y, !wholeColor), palindex),
      ),
    );
  }

  /** Copies the selection of the active layer into the app's clipboard (not the system one). */
  function copy() {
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
    clipboard.value = { fragment, palette: paletteOf(fragment), patternId: pattern.id };
    return true;
  }

  async function cut() {
    if (!copy()) return;
    await deleteSelected();
    if (!floatingOf(patternStore.pattern)) set(patternStore.pattern.id, undefined);
  }

  /**
   * Pastes the clipboard into the active pattern as a floating fragment (see `FloatingFragment`):
   * at the place it was copied from (shifted a bit in its own pattern, so the paste is visible), kept inside the pattern.
   * Colors are matched by brand and number when it's placed; missing ones are added to the palette in the same undo step.
   */
  async function paste() {
    const content = clipboard.value;
    const pattern = patternStore.pattern;
    if (!content || pattern.isNil) return;
    await placeFloating();

    const offset = content.patternId === pattern.id ? PASTE_OFFSET : 0;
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
      lifted: false,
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
    lastSelectionTool,
    selectionMade,
    set,
    active,
    hasSelection,
    hasClipboard,
    canUndoSelection,
    setActive,
    undo,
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
