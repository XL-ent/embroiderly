<script lang="ts" setup>
import { useShortcuts } from "@embroiderly/ui";

import { ref, useTemplateRef } from "vue";

import { tools } from "~/lib/tools/";
import { useEditorStateStore } from "~/stores/";

import QuickAccessStrip from "./QuickAccessStrip.vue";
import ToolbarDock from "./ToolbarDock.vue";

export interface EditorWorkspaceToolbarProps {
  /** Whether the drawing tools are disabled. */
  disabled?: boolean;
}

defineProps<EditorWorkspaceToolbarProps>();
/** The canvas surrounded by the toolbar docks. */
defineSlots<{ default(): unknown }>();

const editorStateStore = useEditorStateStore();

/** Whether a group is being dragged, so all docks show where it can be dropped. */
const dragging = ref(false);

/** Drop zones for new lanes are shown over the canvas, so they don't cover neighboring docks. */
const canvas = useTemplateRef("canvas");

// Define shorter key sequences for enabling top-left and bottom-left positional stitch tools if the user hasn't typed the full shortcut.
useShortcuts({
  "P-T": () => (editorStateStore.selectedTool = tools.PetiteStitchTL),
  "P-B": () => (editorStateStore.selectedTool = tools.PetiteStitchBL),

  "Q-T": () => (editorStateStore.selectedTool = tools.QuarterStitchTL),
  "Q-B": () => (editorStateStore.selectedTool = tools.QuarterStitchBL),
});
</script>

<template>
  <!-- It's focusable, so a press on it keeps the focus inside the application, where shortcuts are handled. -->
  <div tabindex="-1" :class="$style.root">
    <ToolbarDock
      v-model:dragging="dragging"
      dock="top"
      :disabled="disabled"
      :drop-zone-target="canvas"
      :class="$style.top"
    />
    <ToolbarDock v-model:dragging="dragging" dock="left" :disabled="disabled" :drop-zone-target="canvas" />
    <div ref="canvas" :class="$style.canvas"><slot></slot></div>
    <QuickAccessStrip :area="canvas" :disabled="disabled" />
    <ToolbarDock v-model:dragging="dragging" dock="right" :disabled="disabled" :drop-zone-target="canvas" />
    <ToolbarDock
      v-model:dragging="dragging"
      dock="bottom"
      :disabled="disabled"
      :drop-zone-target="canvas"
      :class="$style.bottom"
    />
  </div>
</template>

<style module>
.root {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-rows: auto minmax(0, 1fr) auto;

  min-width: 0;
  min-height: 0;

  outline: none;
}

.top,
.bottom {
  grid-column: 1 / -1;
}

.canvas {
  position: relative;

  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);

  min-width: 0;
  min-height: 0;
}
</style>
