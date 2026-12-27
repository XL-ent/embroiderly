import { useToast } from "@embroiderly/ui";

import { tryOnScopeDispose } from "@vueuse/core";

import { useEditor, useI18n } from "~/composables/";
import { DEFAULT_FLOSS_ESTIMATE_SETTINGS, Pattern } from "~/lib/pattern/";
import { LoggerService } from "~/services/";
import { useSettingsStore } from "~/settings/";
import { usePatternFileStore } from "~/stores/";

import { patternExportNames, readPatternMeta } from "../lib/meta/";
import { renderStudioSnapshot } from "../lib/studio/export.ts";
import type { StudioSnapshot } from "../lib/studio/export.ts";
import { findKnownFolder, findStudioExport, writeFilesInOrder } from "../lib/studio/files.ts";
import { studioDataFileName } from "../lib/studio/index.ts";
import { runStudioExport } from "../lib/studio/queue.ts";

/**
 * Repeats the export for the studio in the background after the pattern is saved.
 * Only for patterns that were exported once with the button: it asks for everything this one can't ask for.
 */
export function useStudioAutoExport() {
  const { fluent } = useI18n();
  const toast = useToast();
  const settingsStore = useSettingsStore();
  const patternFileStore = usePatternFileStore();
  const { editor, files: editorFiles } = useEditor();

  async function takeSnapshot(
    id: string,
  ): Promise<{ folder: FileSystemDirectoryHandle; snapshot: StudioSnapshot } | undefined> {
    const file = await patternFileStore.getProjectFile(id);
    const parent = file && (await findKnownFolder(file));
    if (!parent) return undefined;

    const data = await editor.loadPattern(id);
    const pattern = Pattern.deserialize(data);
    const { patternId } = readPatternMeta(pattern.pdf.files);
    const exported = patternId && (await findStudioExport(parent, patternId));
    if (!exported) return undefined;

    const tabTitle = patternFileStore.openedPatterns.find((p) => p.id === id)?.title ?? "";
    const names = patternExportNames(pattern.pdf.files, tabTitle, pattern.info.title);
    // With another name it would be a second set, and the studio follows the first one.
    if (!exported.names.includes(studioDataFileName(names.base))) {
      toast.add({ color: "warning", duration: 8000, ...fluent.$ta("pdf-export-studio-renamed", { name: names.base }) });
      return undefined;
    }
    const oxs = await editor.exportPattern(id, "oxs");
    return { folder: exported.folder, snapshot: { data, oxs, pattern, ...names } };
  }

  async function exportSnapshot(folder: FileSystemDirectoryHandle, snapshot: StudioSnapshot) {
    const created = await renderStudioSnapshot(snapshot, {
      flossEstimate: { ...DEFAULT_FLOSS_ESTIMATE_SETTINGS, ...settingsStore.flossEstimate },
      loadSymbolFont: (name) => editorFiles.loadFontContent(name),
    });
    await writeFilesInOrder(folder, created);
    LoggerService.info(`Exported ${created.length} files for the studio after saving (${snapshot.base})`);
    toast.add({
      type: "background",
      color: "success",
      duration: 3000,
      title: fluent.$t("pdf-export-studio-updated"),
    });
  }

  function reportFailure(err: unknown) {
    LoggerService.error(`Failed to export for the studio after saving: ${err}`);
    const message = fluent.$ta("pdf-export-studio-failed") as { title: string; description: string };
    const description = `${message.description} ${err instanceof Error ? err.message : String(err)}`;
    toast.add({ color: "error", duration: Infinity, title: message.title, description });
  }

  const { off } = patternFileStore.onPatternSaved(async ({ id, changed }) => {
    if (!changed || !settingsStore.other.exportForStudioOnSave) return;
    try {
      // Saving waits only for the snapshot.
      const taken = await takeSnapshot(id);
      if (taken) void runStudioExport(id, () => exportSnapshot(taken.folder, taken.snapshot).catch(reportFailure));
    } catch (err) {
      reportFailure(err);
    }
  });
  tryOnScopeDispose(off);
}
