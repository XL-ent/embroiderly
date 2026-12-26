import { PdfExportService } from "@embroiderly/pdf-export";
import { useToast } from "@embroiderly/ui";

import { tryOnScopeDispose } from "@vueuse/core";

import { useEditor, useI18n } from "~/composables/";
import { DEFAULT_FLOSS_ESTIMATE_SETTINGS, Pattern, PdfAsset } from "~/lib/pattern/";
import { LoggerService } from "~/services/";
import { useSettingsStore } from "~/settings/";
import { usePatternFileStore } from "~/stores/";

import { createPdfFlossUsageAsset } from "../lib/floss-usage/";
import { loadPdfFonts } from "../lib/fonts.ts";
import {
  DEFAULT_PATTERN_META,
  PATTERN_META_FILE_NAME,
  createPatternMetaAsset,
  patternExportNames,
  readPatternMeta,
} from "../lib/meta/";
import { readPdfOutputSettings } from "../lib/settings/";
import { createStudioFiles } from "../lib/studio/export.ts";
import { findKnownFolder, findStudioExport, writeFilesInOrder } from "../lib/studio/files.ts";
import { studioDataFileName } from "../lib/studio/index.ts";
import { runStudioExport } from "../lib/studio/queue.ts";

/** The pattern as it was at the moment of saving: the user may continue to edit it, or close it. */
interface Snapshot {
  data: Uint8Array;
  oxs: Uint8Array;
  pattern: Pattern;
  folder: FileSystemDirectoryHandle;
  sku: string;
  title: string;
  base: string;
}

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

  async function takeSnapshot(id: string): Promise<Snapshot | undefined> {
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
    return { data, oxs: await editor.exportPattern(id, "oxs"), pattern, folder: exported.folder, ...names };
  }

  async function exportSnapshot({ data, oxs, pattern, folder, sku, title, base }: Snapshot) {
    const service = new PdfExportService();
    try {
      const { fonts, failed } = await loadPdfFonts(pattern.palette.usedSymbolFonts, (name) =>
        editorFiles.loadFontContent(name),
      );
      // Without the font the chart would have no symbols.
      if (failed.length) throw new Error(failed.map(({ name, reason }) => `${name}: ${reason}`).join(", "));

      const flossEstimate = { ...DEFAULT_FLOSS_ESTIMATE_SETTINGS, ...settingsStore.flossEstimate };
      const { files } = pattern.pdf;
      const assets = [
        new PdfAsset({ fileName: "pattern.oxs", content: oxs }),
        ...files,
        createPdfFlossUsageAsset(pattern, flossEstimate),
        ...(files.some((file) => file.fileName === PATTERN_META_FILE_NAME)
          ? []
          : [createPatternMetaAsset({ ...DEFAULT_PATTERN_META })]),
      ];
      // Nothing is previewed, but the service draws on some canvas.
      await service.init(new OffscreenCanvas(1, 1), data, PdfAsset.serialize(assets), PdfAsset.serialize(fonts));
      const created = await createStudioFiles({
        service,
        pattern,
        settings: readPdfOutputSettings(files),
        meta: { ...readPatternMeta(files), sku },
        title,
        base,
        flossEstimate,
      });
      await writeFilesInOrder(folder, created);
      LoggerService.info(`Exported ${created.length} files for the studio after saving (${base})`);
      toast.add({
        type: "background",
        color: "success",
        duration: 3000,
        title: fluent.$t("pdf-export-studio-updated"),
      });
    } finally {
      service.destroy();
    }
  }

  function reportFailure(err: unknown) {
    LoggerService.error(`Failed to export for the studio after saving: ${err}`);
    const message = fluent.$ta("pdf-export-studio-failed") as { title: string; description: string };
    const description = `${message.description} ${err instanceof Error ? err.message : String(err)}`;
    toast.add({ color: "error", duration: 10000, title: message.title, description });
  }

  const { off } = patternFileStore.onPatternSaved(async ({ id, changed }) => {
    if (!changed || !settingsStore.other.exportForStudioOnSave) return;
    try {
      // Saving waits only for the snapshot.
      const snapshot = await takeSnapshot(id);
      if (snapshot) runStudioExport(id, () => exportSnapshot(snapshot).catch(reportFailure));
    } catch (err) {
      reportFailure(err);
    }
  });
  tryOnScopeDispose(off);
}
