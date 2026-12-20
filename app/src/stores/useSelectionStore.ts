import { defineStore } from "pinia";
import { computed, shallowRef } from "vue";

import type { Layer, Pattern } from "~/lib/pattern/";
import { deleteSelection, fillSelection, flipSelection, SelectionMask } from "~/lib/selection/";
import type { LayerChanges } from "~/lib/selection/";

import { useEditorStateStore } from "./useEditorStateStore.ts";
import { usePatternStore } from "./usePatternStore.ts";

/**
 * Holds the selected cells of every open pattern and runs the actions on the selection of the active pattern.
 *
 * The selection is not a part of the pattern's history: undoing an action restores the stitches, not the selection.
 */
export const useSelectionStore = defineStore("embroiderly-selection", () => {
  const patternStore = usePatternStore();
  const editorStateStore = useEditorStateStore();

  const selections = shallowRef(new Map<string, SelectionMask>());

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

  function setActive(mask: SelectionMask | undefined) {
    if (!patternStore.pattern.isNil) set(patternStore.pattern.id, mask);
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

  async function apply(changes: LayerChanges[]) {
    const effective = changes.filter((c) => c.remove.length || c.add.length);
    if (!effective.length) return;
    // A change of several layers must still be undone in one step.
    const transaction = effective.length > 1;
    if (transaction) await patternStore.startTransaction();
    try {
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
    await apply(changesOfTargetLayers((layer) => deleteSelection(layer, mask)));
  }

  async function flip(direction: "horizontal" | "vertical") {
    const mask = active.value;
    if (!mask) return;
    await apply(changesOfTargetLayers((layer) => flipSelection(layer, mask, direction)));
    // The selection follows the mirrored crosses.
    setActive(mask.flip(direction));
  }

  /** Fills the selection with the selected palette color. */
  async function fill() {
    const mask = active.value;
    const palindex = editorStateStore.selectedPaletteItemIndex;
    if (!mask || palindex === undefined) return;
    await apply(changesOfTargetLayers((layer) => fillSelection(layer, mask, palindex)));
  }

  return { get, set, active, hasSelection, setActive, selectAll, clear, invert, deleteSelected, flip, fill };
});
