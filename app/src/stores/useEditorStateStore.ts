import { defineStore } from "pinia";
import { ref, shallowRef, watch } from "vue";

import { PaletteOrder } from "~/lib/pattern/";
import { tools } from "~/lib/tools/";
import type { PatternEditorTool } from "~/lib/tools/";
import type { ZoomState } from "~/lib/types/";

export const enum PaletteMode {
  /** A regular palette mode in which users can select tools and color to draw patterns. */
  Regular = "regular",

  /**
   * A special palette mode which is enabled when users edit the palette.
   * In this mode, users can't select tools and draw patterns.
   * Instead, they can add or remove colors, sort them, assign symbols, etc.
   */
  Editing = "editing",
}

/** How open patterns are arranged in the workspace. */
export const enum WorkspaceLayout {
  /** Only the active pattern is shown (switched by tabs). */
  Single = "single",
  /** All open patterns are shown side by side. */
  Columns = "columns",
  /** All open patterns are shown one under another. */
  Rows = "rows",
}

export const useEditorStateStore = defineStore(
  "embroiderly-pattern-editor-state",
  () => {
    const palettePanelCollapsed = ref(false);
    const palettePanelSize = ref<number>();
    /** The size of the palette panel with the colors and symbols open next to the palette. */
    const palettePanelEditingSize = ref<number>();

    const canvasPanelCollapsed = ref(false);
    const canvasPanelSize = ref<number>();

    /** Shallow, so the tool can be compared with the ones in `tools` (a deep `ref` would wrap it into a proxy). */
    const selectedTool = shallowRef<PatternEditorTool>(tools.FullStitch);
    /** All tools used so far, starting from the current one. Tells which variant of a tool was used last. */
    const recentTools = shallowRef<PatternEditorTool[]>([]);
    watch(
      selectedTool,
      (tool) => (recentTools.value = [tool, ...recentTools.value.filter((recent) => recent !== tool)]),
      { immediate: true, flush: "sync" },
    );
    const selectedPaletteItemIndex = ref<number>();
    const selectedLayerIndex = ref(0);

    const paletteMode = ref(PaletteMode.Regular);
    /** The order in which the palette panel shows colors. The order in the pattern stays the same. */
    const paletteOrder = ref(PaletteOrder.Custom);

    /** Whether to fade stitches of all colors except the selected one. */
    const highlightSelectedColor = ref(false);

    /** Whether to show fabric-colored gaps between stitches, on top of any display mode. */
    const showGaps = ref(false);

    const canvasZoom = ref<ZoomState>(1);

    const workspaceLayout = ref(WorkspaceLayout.Single);

    // The zoom is not reset: it is synced from the canvas of the pattern that becomes active.
    function $reset() {
      selectedTool.value = tools.FullStitch;
      selectedPaletteItemIndex.value = undefined;
      selectedLayerIndex.value = 0;

      paletteMode.value = PaletteMode.Regular;
    }

    return {
      palettePanelCollapsed,
      palettePanelSize,
      palettePanelEditingSize,
      canvasPanelCollapsed,
      canvasPanelSize,
      selectedTool,
      recentTools,
      selectedPaletteItemIndex,
      selectedLayerIndex,
      paletteMode,
      paletteOrder,
      highlightSelectedColor,
      showGaps,
      canvasZoom,
      workspaceLayout,
      $reset,
    };
  },
  {
    persist: {
      pick: [
        "highlightSelectedColor",
        "showGaps",
        "palettePanelCollapsed",
        "palettePanelSize",
        "palettePanelEditingSize",
        "canvasPanelCollapsed",
        "canvasPanelSize",
        "workspaceLayout",
      ],
    },
  },
);
