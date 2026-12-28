<script lang="ts" setup>
import { BlockUI, Splitter, SplitterPanel, useToast } from "@embroiderly/ui";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

import { useDropZone } from "@vueuse/core";
import { round } from "es-toolkit";
import { computed, onMounted, useTemplateRef, watch } from "vue";

import { useI18n, useEditor } from "~/composables/";
import { useAppStartup, useCloseGuard, useToolWindowHost } from "~/composables/core/";
import { usePercentOfContainer } from "~/composables/utils/";
import { ownPatternTitle } from "~/lib/pattern/";
import { useStudioAutoExport } from "~/pdf-export/composables/useStudioAutoExport.ts";
import { useSettingsStore } from "~/settings/";
import {
  PaletteMode,
  WorkspaceLayout,
  useColorCorrectionStore,
  useEditorStateStore,
  usePatternFileStore,
  usePatternStore,
} from "~/stores/";

import {
  WorkspaceCanvasPanel,
  WorkspacePalettePanel,
  WorkspaceColorCorrectionPanel,
  PatternPane,
  PatternWorkspace,
  WelcomeScreen,
} from "./workspace/";
import { EditorWorkspaceToolbar, EditorWorkspaceFooter } from "./workspace/layout/";

const toast = useToast();
const { fluent } = useI18n();
const { editor, events } = useEditor();

const colorCorrectionStore = useColorCorrectionStore();
const editorStateStore = useEditorStateStore();
const patternStore = usePatternStore();
const patternFileStore = usePatternFileStore();
const settingsStore = useSettingsStore();

const { isOverDropZone } = useDropZone(useTemplateRef("drop-zone"), {
  multiple: true,
  async onDrop(files) {
    if (!files) return;

    let lastPatternId: string | undefined;
    for (const file of files) {
      const patternId = await patternFileStore.openPattern({ file });
      if (patternId) lastPatternId = patternId;
    }

    if (lastPatternId) patternFileStore.switchPattern(lastPatternId);
  },
});

const { toPercent } = usePercentOfContainer(useTemplateRef("splitter"));

const palettePanelDefaultSize = toPercent(12, "rem");
// Small enough to narrow the palette smoothly down to "symbol + number" before it snaps to the collapsed state.
const palettePanelMinSize = toPercent(5.5, "rem");
const palettePanelCollapsedSize = toPercent(2.25, "rem");

const canvasToolbarDefaultSize = toPercent(12, "rem");
const canvasToolbarCollapsedSize = toPercent(2.25, "rem");

useAppStartup();
useCloseGuard();
useToolWindowHost();

watch(
  () => patternFileStore.currentPatternId,
  async (patternId) => {
    // The same object is shown by the pattern's pane, so edits of the active pattern are rendered there.
    const pattern = patternId ? await patternFileStore.getPattern(patternId) : undefined;
    // Another pattern may have been activated while this one was loading.
    if (patternId !== patternFileStore.currentPatternId) return;
    patternStore.setPattern(pattern);

    editorStateStore.$reset();
    // Select the first color, so the full stitch tool (selected by default) draws on the first left click.
    if (pattern?.palette.items.length) editorStateStore.selectedPaletteItemIndex = 0;
  },
  { immediate: true },
);

watch(
  () => patternFileStore.openedPatterns.find((p) => p.id === patternFileStore.currentPatternId)?.title,
  async (title) => {
    document.title = title === undefined ? "Embroiderly" : `${title} | Embroiderly`;
    if (__TAURI__) await getCurrentWebviewWindow().setTitle(document.title);
  },
  { immediate: true },
);

watch(
  () => settingsStore.autoSaveIntervalInMillis,
  (ms) => editor.setAutoSaveInterval(ms),
  { immediate: true },
);

events.on("pattern-info:update", (patternInfo) => {
  // Without a title of its own, the pattern keeps the name of its file in the tab.
  const title = ownPatternTitle(patternInfo.title);
  if (title) patternFileStore.updateOpenedPattern(patternStore.pattern.id, title);
});

/** The patterns shown side by side, or nothing if only the active pattern is shown. */
const tiledPatternIds = computed(() => {
  if (editorStateStore.workspaceLayout === WorkspaceLayout.Single) return [];
  const ids = patternFileStore.openedPatterns.map((p) => p.id);
  return ids.length > 1 ? ids : [];
});

useStudioAutoExport();

events.on("app:pattern-saved", (patternId) => {
  if (patternId === patternStore.pattern.id) {
    toast.add({ type: "background", color: "success", title: fluent.$t("pattern-save-success"), duration: 3000 });
  }
});

const mainElement = useTemplateRef("main");

onMounted(async () => {
  // Shortcuts are handled inside the application element, so without it they don't work until the first click.
  if (document.activeElement === document.body) mainElement.value?.focus({ preventScroll: true });

  // In production, the app window is hidden by default to prevent the blank screen appearance.
  if (__TAURI__) await getCurrentWebviewWindow().show();
});
</script>

<template>
  <main ref="main" tabindex="-1" :class="$style.main">
    <Splitter ref="splitter" direction="horizontal" :class="$style.splitter">
      <WorkspacePalettePanel
        :aria-label="$t('palette-panel')"
        collapsible
        :collapsed-size="palettePanelCollapsedSize"
        :min-size="palettePanelMinSize"
        :default-size="editorStateStore.palettePanelSize ?? palettePanelDefaultSize"
        @collapse="editorStateStore.palettePanelCollapsed = true"
        @expand="editorStateStore.palettePanelCollapsed = false"
      />

      <SplitterPanel :class="$style.workspace">
        <EditorWorkspaceToolbar :disabled="patternStore.pattern.isNil">
          <BlockUI
            ref="drop-zone"
            :blocked="editorStateStore.paletteMode === PaletteMode.Editing || isOverDropZone"
            tabindex="-1"
          >
            <Splitter
              v-if="tiledPatternIds.length"
              :key="`${editorStateStore.workspaceLayout}:${tiledPatternIds.join()}`"
              :direction="editorStateStore.workspaceLayout === WorkspaceLayout.Rows ? 'vertical' : 'horizontal'"
              :class="$style.content"
            >
              <SplitterPanel v-for="id in tiledPatternIds" :key="id" :min-size="10">
                <PatternPane :pattern-id="id" v-bind="settingsStore.canvas" />
              </SplitterPanel>
            </Splitter>
            <WelcomeScreen v-else-if="patternStore.pattern.isNil" :class="$style.content" />
            <PatternWorkspace
              v-else
              v-bind="settingsStore.canvas"
              :pattern="patternStore.pattern"
              data-tour="canvas"
              :class="$style.content"
            />
          </BlockUI>
        </EditorWorkspaceToolbar>

        <WorkspaceColorCorrectionPanel v-if="colorCorrectionStore.open" :class="$style.side" />

        <EditorWorkspaceFooter :disabled="patternStore.pattern.isNil" :class="$style.footer" />
      </SplitterPanel>

      <WorkspaceCanvasPanel
        :aria-label="$t('canvas-panel')"
        data-tour="canvas-panel"
        collapsible
        :collapsed-size="canvasToolbarCollapsedSize"
        :min-size="canvasToolbarDefaultSize"
        :default-size="editorStateStore.canvasPanelSize ?? canvasToolbarDefaultSize"
        @collapse="editorStateStore.canvasPanelCollapsed = true"
        @expand="editorStateStore.canvasPanelCollapsed = false"
        @resize="editorStateStore.canvasPanelSize = round($event, 2)"
      />
    </Splitter>
  </main>
</template>

<style module>
.main {
  overflow: hidden;

  outline: none;
}

.splitter {
  width: 100%;
  height: 100%;
}

.workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: minmax(0, 1fr) auto;

  min-width: 0;
  min-height: 0;
}

.side {
  grid-column: 2;
}

.footer {
  grid-column: 1 / -1;
}

.content {
  width: 100%;
  height: 100%;
}
</style>
