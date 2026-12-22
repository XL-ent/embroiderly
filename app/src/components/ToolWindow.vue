<script setup lang="ts">
import { Progress, useToast } from "@embroiderly/ui";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

import { defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";

import { useEditor, useI18n } from "~/composables/";
import { useTauriListener } from "~/composables/tauri/";
import { Pattern, PatternPdf } from "~/lib/pattern/";
import { mergePatternPdf } from "~/pdf-export/lib/merge/";
import type { PdfExportState } from "~/pdf-export/lib/merge/";
import { LoggerService } from "~/services/";
import { usePatternFileStore, usePatternStore } from "~/stores/";
import { onPatternChanged, sendWindowRequest } from "~/utils/tool-windows.ts";
import type { ToolWindowInfo, ToolWindowTask } from "~/utils/tool-windows.ts";
import { patternFilesStorageKey } from "~/utils/windows.ts";

/** The content of a tool window: a single dialog instead of the editor (see `utils/tool-windows.ts`). */
const { tool } = defineProps<{ tool: ToolWindowInfo }>();

const ImageImportModal = defineAsyncComponent(() => import("~/components/image-import/ImageImportModal.vue"));
const PdfExportModal = defineAsyncComponent(() => import("~/pdf-export/components/PdfExportModal.vue"));

const appWindow = getCurrentWebviewWindow();
const { fluent } = useI18n();
const { editor } = useEditor();
const toast = useToast();
const patternStore = usePatternStore();
const patternFileStore = usePatternFileStore();

const task = shallowRef<ToolWindowTask>();
const open = ref(false);

async function closeWindow() {
  // The label may be given to another tool window later, so don't leave the list of patterns under it.
  localStorage.removeItem(patternFilesStorageKey());
  await appWindow.destroy();
}

watch(open, async (value) => {
  if (value) return;
  // The dialog opens itself again if there is something to ask the user first.
  await nextTick();
  if (!open.value) await closeWindow();
});

// The window is closed bypassing the dialog (e.g. by `Alt+F4` or from the taskbar).
useTauriListener(
  appWindow.onCloseRequested(async (event) => {
    event.preventDefault();
    if (open.value) open.value = false;
    else await closeWindow();
  }),
);

onMounted(async () => {
  try {
    const received = await sendWindowRequest("get-task", { token: tool.token });
    if (received.kind === "pdf-export") await startPdfExport(received);
    else document.title = fluent.$t("image-import");
    await appWindow.setTitle(document.title);

    task.value = received;
    open.value = true;
  } catch (error) {
    LoggerService.error(`Failed to start the tool window: ${error}`);
    return closeWindow();
  }
  // In production, windows are hidden until there is something to show.
  await appWindow.show();
});

// === PDF export ===

const exportState = shallowRef<PdfExportState>();
/** The PDF of the pattern as this window knows it: what is sent back is compared with it. */
let basePdf = new PatternPdf();
/** Remounts the dialog with the fresh pattern. */
const exportKey = ref(0);
/** Whether the pattern was changed in its own window since it was loaded here. */
const outdated = ref(false);
let saving = false;

/** Reads the pattern with its unsaved changes from the storage shared by the windows. */
async function loadPattern(id: string) {
  outdated.value = false;
  const pattern = Pattern.deserialize(await editor.loadPattern(id));
  patternStore.setPattern(pattern);
  basePdf = pattern.pdf;
}

async function startPdfExport({ patternId, title, pdf, savedPdf }: ToolWindowTask & { kind: "pdf-export" }) {
  patternFileStore.openedPatterns = [];
  patternFileStore.adoptPatterns([{ id: patternId, title }]);
  await loadPattern(patternId);
  exportState.value = { pdf: PatternPdf.deserialize(pdf), saved: PatternPdf.deserialize(savedPdf) };
  document.title = `${fluent.$t("pdf-export")} | ${title}`;
}

async function savePdf(pdf: PatternPdf) {
  saving = true;
  try {
    await sendWindowRequest("save-pdf", {
      patternId: patternStore.pattern.id,
      base: PatternPdf.serialize(basePdf),
      pdf: PatternPdf.serialize(pdf),
    });
    basePdf = PatternPdf.deserialize(PatternPdf.serialize(pdf));
  } finally {
    saving = false;
  }
}

async function refreshPattern(state: PdfExportState) {
  const base = basePdf;
  const { id } = patternStore.pattern;
  try {
    editor.detachPattern(id);
    await loadPattern(id);
    exportState.value = {
      pdf: mergePatternPdf(base, state.pdf, basePdf),
      saved: mergePatternPdf(base, state.saved, basePdf),
    };
    exportKey.value++;
  } catch (error) {
    LoggerService.error(`Failed to refresh the pattern in the tool window: ${error}`);
    toast.add({ color: "error", title: fluent.$t("tool-window-pattern-closed") });
  }
}

onUnmounted(
  onPatternChanged((patternId) => {
    // Saving from here changes the pattern too.
    if (!saving && patternId === patternStore.pattern.id) outdated.value = true;
  }),
);

// === Image import ===

const finishing = ref(false);

async function finishImport(pattern?: Uint8Array) {
  if (!pattern) {
    open.value = false;
    return;
  }

  finishing.value = true;
  try {
    await sendWindowRequest("finish-import", { opener: tool.opener, pattern });
    await closeWindow();
  } catch (error) {
    LoggerService.error(`Failed to pass the imported pattern to the "${tool.opener}" window: ${error}`);
    toast.add({ color: "error", title: fluent.$t("tool-window-import-failure") });
  } finally {
    finishing.value = false;
  }
}
</script>

<template>
  <PdfExportModal
    v-if="task?.kind === 'pdf-export'"
    :key="exportKey"
    v-model:open="open"
    detached
    :initial-state="exportState"
    :outdated="outdated"
    :save="savePdf"
    @refresh="refreshPattern"
  />
  <ImageImportModal
    v-else-if="task"
    v-model:open="open"
    detached
    :initial-state="task.state"
    :finishing="finishing"
    @close="finishImport"
  />
  <Progress v-else size="sm" />
</template>
