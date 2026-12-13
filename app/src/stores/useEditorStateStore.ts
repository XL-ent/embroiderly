import { defineStore } from "pinia";
import { ref } from "vue";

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

export const useEditorStateStore = defineStore(
  "embroiderly-pattern-editor-state",
  () => {
    const palettePanelCollapsed = ref(false);
    const palettePanelSize = ref<number>();

    const canvasPanelCollapsed = ref(false);
    const canvasPanelSize = ref<number>();

    const selectedTool = ref<PatternEditorTool>(tools.FullStitch);
    const selectedPaletteItemIndex = ref<number>();
    const selectedLayerIndex = ref(0);

    const paletteMode = ref(PaletteMode.Regular);

    /** Whether to fade stitches of all colors except the selected one. */
    const highlightSelectedColor = ref(false);

    /** Whether to show fabric-colored gaps between stitches, on top of any display mode. */
    const showGaps = ref(false);

    const canvasZoom = ref<ZoomState>(1);

    function $reset() {
      selectedTool.value = tools.FullStitch;
      selectedPaletteItemIndex.value = undefined;
      selectedLayerIndex.value = 0;

      paletteMode.value = PaletteMode.Regular;

      canvasZoom.value = 1;
    }

    return {
      palettePanelCollapsed,
      palettePanelSize,
      canvasPanelCollapsed,
      canvasPanelSize,
      selectedTool,
      selectedPaletteItemIndex,
      selectedLayerIndex,
      paletteMode,
      highlightSelectedColor,
      showGaps,
      canvasZoom,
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
        "canvasPanelCollapsed",
        "canvasPanelSize",
      ],
    },
  },
);
