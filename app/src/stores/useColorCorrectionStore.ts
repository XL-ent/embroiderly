import { defineStore } from "pinia";
import { computed, ref, shallowRef, watch } from "vue";

import { useEditor } from "~/composables/useEditor.ts";
import { correctColors, createColorCorrection, isNeutral } from "~/lib/color-correction/";
import type { ColorCorrection } from "~/lib/color-correction/";
import { deserializeBrandPalette } from "~/lib/pattern/";
import type { BrandPaletteItem } from "~/lib/pattern/";
import type { ColorPreview } from "~/lib/pixi/";
import { SelectionMask, selectedFullStitches } from "~/lib/selection/";
import { LoggerService } from "~/services/";

import { useEditorStateStore } from "./useEditorStateStore.ts";
import { usePatternStore } from "./usePatternStore.ts";
import { useSelectionStore } from "./useSelectionStore.ts";
import type { ThreadChange } from "./useSelectionStore.ts";

/** The palette to take threads from if there is no one for the brand of the pattern. */
const DEFAULT_CATALOG = "DMC";

/**
 * The color correction panel: changes the colors of the selected crosses (or of the whole active layer without a selection).
 *
 * The result is only shown on the canvas until it's applied: with the button, or like a floating fragment,
 * when the selection is dropped or replaced or another action needs the pattern.
 */
export const useColorCorrectionStore = defineStore(
  "embroiderly-color-correction",
  () => {
    const { events, files } = useEditor();
    const patternStore = usePatternStore();
    const editorStateStore = useEditorStateStore();
    const selectionStore = useSelectionStore();

    const open = ref(false);
    /** Whether the canvas panel was collapsed to make room for this one, so it's expanded back on close. */
    const canvasPanelYielded = ref(false);

    const correction = shallowRef(createColorCorrection());
    /** Whether the next click on the canvas or on the palette picks the target color. */
    const picking = ref(false);

    /** Increased when the stitches of the active pattern change, since they aren't reactive. */
    const revision = ref(0);
    events.on("app:pattern-changed", () => {
      revision.value++;
    });

    const catalog = shallowRef<BrandPaletteItem[]>([]);
    /** The brand most colors of the pattern have. */
    const brand = computed(() => {
      if (!open.value) return undefined;
      const counts = new Map<string, number>();
      for (const item of patternStore.pattern.palette.items) counts.set(item.brand, (counts.get(item.brand) ?? 0) + 1);
      return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? DEFAULT_CATALOG;
    });
    watch(
      brand,
      async (name) => {
        if (name === undefined) return;
        try {
          const { system, custom } = await files.getPalettesList();
          const group = !system.includes(name) && custom.includes(name) ? "custom" : "system";
          const found = system.includes(name) || custom.includes(name);
          const palette = deserializeBrandPalette(await files.loadPalette(group, found ? name : DEFAULT_CATALOG));
          if (brand.value === name) catalog.value = palette;
        } catch (err) {
          // The threads of the pattern can still be used.
          LoggerService.error(`Failed to load the threads for the color correction: ${err}`);
        }
      },
      { immediate: true },
    );

    /**
     * The crosses to change. A floating fragment isn't a part of the pattern, so there are none until it's placed.
     * A hidden layer has none either, since its changes would not be seen.
     */
    const scope = computed(() => {
      void revision.value;
      const { pattern } = patternStore;
      const layerIndex = editorStateStore.selectedLayerIndex;
      const layer = pattern.layers.get(layerIndex);
      if (!open.value || pattern.isNil || !layer?.visible || selectionStore.floatingOf(pattern)) return undefined;

      const mask = selectionStore.active;
      const { width, height } = pattern.fabric;
      const usage = new Map<number, number>();
      let size = 0;
      for (const { palindex } of selectedFullStitches(layer, mask ?? SelectionMask.all(width, height))) {
        usage.set(palindex, (usage.get(palindex) ?? 0) + 1);
        size++;
      }
      return { layerIndex, mask, usage, size };
    });

    /** Whether the options are changed, even if the threads stay the same. */
    const changed = computed(() => !isNeutral(correction.value));

    const change = computed<ThreadChange | undefined>(() => {
      if (!scope.value || !changed.value) return undefined;
      const { layerIndex, mask, usage } = scope.value;
      const threads = correctColors(usage, patternStore.pattern.palette.items, catalog.value, correction.value);
      return threads.size ? { layerIndex, mask, threads } : undefined;
    });

    /** The change being applied. It's still shown, so the old colors don't flash. */
    const applying = shallowRef<ThreadChange>();

    const preview = computed<ColorPreview | undefined>(() => {
      const shown = applying.value ?? change.value;
      if (!shown) return undefined;
      const { layerIndex, mask, threads } = shown;
      return { layerIndex, mask, colors: new Map([...threads].map(([palindex, { color }]) => [palindex, color])) };
    });

    function update(options: Partial<ColorCorrection>) {
      correction.value = { ...correction.value, ...options };
    }

    /** Returns the options to their initial state. */
    function reset() {
      const { paletteOnly } = correction.value;
      correction.value = { ...createColorCorrection(), paletteOnly };
      picking.value = false;
    }

    function pick(target: BrandPaletteItem) {
      picking.value = false;
      update({ target });
    }
    // The color can be picked in the palette too.
    watch(
      () => editorStateStore.selectedPaletteItemIndex,
      (palindex) => {
        const item = palindex === undefined ? undefined : patternStore.pattern.palette.get(palindex);
        if (picking.value && item) pick(item);
      },
    );

    selectionStore.setPendingChange({
      take() {
        const taken = change.value;
        if (!taken) {
          // The options changed nothing, so they are dropped. While a fragment is being placed, they are yet to be used.
          if (scope.value) reset();
          return undefined;
        }
        applying.value = taken;
        reset();
        return taken;
      },
      applied: () => (applying.value = undefined),
      cancel() {
        if (!changed.value) return false;
        reset();
        return true;
      },
    });

    watch(changed, (value) => {
      if (value && selectionStore.floatingOf(patternStore.pattern)) void selectionStore.placeFloating();
    });
    // The options are for the selected crosses, so without them they must not spread to the whole layer.
    watch(
      () => selectionStore.active,
      (mask, previous) => {
        if (previous && !mask) reset();
      },
      { flush: "sync" },
    );
    watch(() => patternStore.pattern.id, reset);

    function apply() {
      return selectionStore.commitPending();
    }

    /** Moves the border of the selection by one cell. */
    function resizeSelection(direction: "grow" | "shrink") {
      const mask = selectionStore.active?.[direction]();
      if (mask && !mask.isEmpty) void selectionStore.setActive(mask, { refine: true });
    }

    const wandTolerance = ref(0.3);
    /** How the magic wand was used last, and the selection it made. */
    const lastWand = shallowRef<{ repeat: (tolerance: number) => SelectionMask; mask: SelectionMask | undefined }>();
    /** The options for the magic wand. It has a tolerance only while the panel with it is open. */
    const wand = computed(() => {
      if (!open.value) return undefined;
      return {
        tolerance: wandTolerance.value,
        used: (repeat: (tolerance: number) => SelectionMask) =>
          (lastWand.value = { repeat, mask: selectionStore.active }),
      };
    });
    // The selection follows the tolerance while it's still as the wand made it.
    watch(wandTolerance, (tolerance) => {
      const last = lastWand.value;
      if (!last?.mask || last.mask !== selectionStore.active) return;
      const mask = last.repeat(tolerance);
      if (mask.isEmpty) return;
      void selectionStore.setActive(mask, { refine: true, mergeable: true });
      lastWand.value = { ...last, mask };
    });

    /** Opens or closes the panel. The canvas panel is collapsed to its icons meanwhile, so the canvas keeps its size. */
    function toggle(value = !open.value) {
      if (value === open.value) return;
      if (value) {
        canvasPanelYielded.value = !editorStateStore.canvasPanelCollapsed;
        editorStateStore.canvasPanelCollapsed = true;
      } else {
        reset();
        if (canvasPanelYielded.value) editorStateStore.canvasPanelCollapsed = false;
      }
      open.value = value;
    }

    return {
      open,
      canvasPanelYielded,
      toggle,
      correction,
      update,
      reset,
      changed,
      change,
      preview,
      scope,
      picking,
      pick,
      apply,
      resizeSelection,
      wandTolerance,
      wand,
    };
  },
  { persist: { pick: ["open", "canvasPanelYielded", "wandTolerance"] } },
);
