<script setup lang="ts">
import { PdfExportService } from "@embroiderly/pdf-export";
import defaultTemplate from "@embroiderly/pdf-export/template.typ?raw";
import {
  BlockUI,
  Button,
  Dialog,
  Pagination,
  Progress,
  Splitter,
  SplitterPanel,
  ToolToggleGroup,
  ToolToggle,
  useConfirm,
  useToast,
  Separator,
} from "@embroiderly/ui";

import { refAutoReset, useDebounceFn, useDevicePixelRatio, useElementSize, useThrottleFn } from "@vueuse/core";
import { isEqual } from "es-toolkit";
import { ref, computed, onMounted, onUnmounted, shallowRef, toRaw, watch, useTemplateRef } from "vue";

import DialogWindowControls from "~/components/DialogWindowControls.vue";
import { useEditor, useFilePicker, useI18n } from "~/composables/";
import {
  DEFAULT_FLOSS_ESTIMATE_SETTINGS,
  PatternPdf,
  PdfAsset,
  ownPatternTitle,
  stripPatternExtension,
} from "~/lib/pattern/";
import { PatternImageRenderer } from "~/lib/pixi/";
import { LoggerService, MetricsService } from "~/services/";
import { useSettingsStore } from "~/settings/";
import { usePatternFileStore, usePatternStore } from "~/stores/";
import { openToolWindow } from "~/utils/tool-windows.ts";

import { useScreenResolution } from "../composables/useScreenResolution.ts";
import { useStudioFolder } from "../composables/useStudioFolder.ts";
import { pdfDesignImageNames, readPdfDesignFields } from "../lib/design/";
import type { PdfDesignValues } from "../lib/design/";
import { pdfFileBaseName, pdfFileName, pdfFolderName } from "../lib/file-names/";
import { createPdfFlossUsageAsset } from "../lib/floss-usage/";
import { dpiToPixelPerPt, pageImageDpi, pageImageFileName, withImageDpi } from "../lib/image-export/";
import type { PageImageFormat } from "../lib/image-export/";
import type { PdfExportState } from "../lib/merge/";
import {
  DEFAULT_PATTERN_META,
  PATTERN_META_FILE_NAME,
  createPatternMetaAsset,
  readPatternMeta,
  suggestPatternMeta,
  withPatternMeta,
} from "../lib/meta/";
import {
  CUSTOM_PDF_PRESET_VALUE,
  InvalidPdfPresetError,
  PDF_PRESET_FILE_EXTENSION,
  applyPdfOverrides,
  countPdfOverrides,
  pickPdfPresetBySize,
  createBuiltinPdfPreset,
  createPdfPresetRefAsset,
  diffPdfSettings,
  isGeneratedPdfFile,
  mergePdfAssets,
  packPdfPreset,
  pdfPresetMatches,
  readPdfPresetRef,
  replacePdfFile,
  sortPdfPresets,
  PDF_PRESET_REF_FILE_NAME,
} from "../lib/presets/";
import type { PdfPreset, PdfPresetRef, PdfPresetRule } from "../lib/presets/";
import { OpfsPdfPresetStorage, PdfPresetLibrary } from "../lib/presets/library.ts";
import type { PdfPresetVersionInfo } from "../lib/presets/library.ts";
import { POINTS_PER_INCH, pdfPreviewPixelPerPt, pdfPreviewScale, wheelPdfPreviewZoom } from "../lib/preview-zoom/";
import type { PdfPreviewZoom } from "../lib/preview-zoom/";
import {
  PDF_OUTPUT_SETTINGS_FILE_NAME,
  DEFAULT_PDF_OUTPUT_SETTINGS,
  createPdfOutputSettingsAsset,
  PDF_PAPERS,
  normalizePdfOutputSettings,
  readPdfOutputSettings,
  switchPdfPaper,
  templateUsesOutputSettings,
} from "../lib/settings/";
import type { PdfOutputSettings } from "../lib/settings/";
import {
  createStudioData,
  readStudioPatternId,
  sha256Hex,
  studioDataFileName,
  studioPages,
  studioPdfFileName,
  studioPdfSettings,
  studioPreviewFileName,
} from "../lib/studio/";
import type { StudioPdfFile, StudioPreview } from "../lib/studio/";
import { readTextFile, writeFilesInOrder } from "../lib/studio/files.ts";
import type { FolderFile } from "../lib/studio/files.ts";
import {
  useTypstEditorStateStore,
  TypstEditorViewMode,
  TypstEditorAsideBlock,
} from "../stores/useTypstEditorStateStore.ts";

import PdfDesignSettings from "./PdfDesignSettings.vue";
import PdfImageExport from "./PdfImageExport.vue";
import PdfOutputSettingsBlock from "./PdfOutputSettings.vue";
import PdfPresetPanel from "./PdfPresetPanel.vue";
import PdfPreviewZoomControls from "./PdfPreviewZoom.vue";
import PdfScreenCalibration from "./PdfScreenCalibration.vue";
import TypstAssets from "./TypstAssets.vue";
import type { TypstAssetType } from "./TypstAssets.vue";
import TypstEditor from "./TypstEditor.vue";
import TypstSettings from "./TypstSettings.vue";
import TypstToolbar from "./TypstToolbar.vue";

const open = defineModel<boolean>("open", { default: false });
const {
  initialState = undefined,
  detached = false,
  save = undefined,
} = defineProps<{
  /** The state taken over from another window. */
  initialState?: PdfExportState;
  /** Whether the dialog is shown in a window of its own. */
  detached?: boolean;
  /** Whether the pattern was changed in its own window since the dialog was opened. */
  outdated?: boolean;
  /** Stores the PDF in the pattern. By default, in the active one. */
  save?: (pdf: PatternPdf) => Promise<void>;
}>();
const emit = defineEmits<{
  /** The user wants to load the changed pattern. */
  refresh: [state: PdfExportState];
}>();

const patternStore = usePatternStore();
const patternFileStore = usePatternFileStore();
const settingsStore = useSettingsStore();

const typstEditorStateStore = useTypstEditorStateStore();
// The dialog always opens with the preview and the output settings: the template code is one click away.
typstEditorStateStore.viewMode = TypstEditorViewMode.Preview;
typstEditorStateStore.activeAsideBlock = TypstEditorAsideBlock.Output;

const { editor: patternEditor, files: patternFiles } = useEditor();
const filePicker = useFilePicker();
const { fluent } = useI18n();
const confirm = useConfirm();
const toast = useToast();

const service = new PdfExportService();

const typstEditor = useTemplateRef("typst-editor");
const canvas = useTemplateRef("canvas");

const pdf = ref(clonePdf(initialState?.pdf ?? patternStore.pattern.pdf));
/**
 * The state of the PDF as it was saved in the pattern, or as it was resolved from the preset when the dialog opened.
 * Picking up a newer preset version on open is not a change the user has to save.
 */
const savedPdf = ref(clonePdf(pdf.value));
const isDirty = computed(() => !isEqual(savedPdf.value, clonePdf(pdf.value)));

/** A deep copy of the PDF; works with the reactive proxies of the assets too. */
function clonePdf(value: PatternPdf) {
  const assets = (list: PdfAsset[]) =>
    list.map((asset) => new PdfAsset({ fileName: asset.fileName, content: toRaw(asset).content.slice() }));
  return new PatternPdf({
    template: value.template,
    files: assets(value.files),
    fonts: assets(value.fonts),
    images: assets(value.images),
  });
}

const totalPages = ref<number>();
const currentPage = ref(1);

const currentSelection = ref("");

const isDark = computed(() => {
  return settingsStore.ui.theme === "system"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : settingsStore.ui.theme === "dark";
});

let forceClosing = false;
watch(open, async (value) => {
  if (value || forceClosing || !isDirty.value) return;

  open.value = true; // Reka UI flips this to `false` on its own; revert immediately.

  const accepted = await confirm.open(fluent.$ta("pdf-export-unsaved-changes")).result;
  if (accepted === undefined) return;
  if (accepted && !(await saveTemplate())) return;

  forceClosing = true;
  open.value = false;
});

watch(
  () => pdf.value.template,
  useDebounceFn((template) => updatePreview({ template, page: currentPage.value }), 1000),
);
watch(
  currentPage,
  useThrottleFn((page) => updatePreview({ page }), 1000),
);

// Preview zoom: the page is rendered at the resolution of its size on the screen.
const previewViewport = useTemplateRef("preview-viewport");
const PREVIEW_VIEWPORT_PADDING = 32;
const { width: previewViewportWidth, height: previewViewportHeight } = useElementSize(previewViewport);
const { pixelRatio } = useDevicePixelRatio();
const { pxPerInch, isCalibrated, resetCalibration } = useScreenResolution();
const previewZoom = ref<PdfPreviewZoom>("fit");
/** The size of the previewed page, in points. */
const previewPageSize = ref<{ width: number; height: number }>();
/** CSS pixels per point. */
const previewScale = computed(() =>
  previewPageSize.value
    ? pdfPreviewScale(
        previewZoom.value,
        previewPageSize.value,
        {
          width: previewViewportWidth.value - PREVIEW_VIEWPORT_PADDING,
          height: previewViewportHeight.value - PREVIEW_VIEWPORT_PADDING,
        },
        pxPerInch.value,
      )
    : pxPerInch.value / POINTS_PER_INCH,
);
/** 100% is the real size of the page on the screen. */
const previewZoomPercent = computed(() => Math.round((previewScale.value / pxPerInch.value) * POINTS_PER_INCH * 100));
const previewPixelPerPt = computed(() =>
  pdfPreviewPixelPerPt(previewScale.value, previewPageSize.value, pixelRatio.value),
);
const canvasStyle = computed(() =>
  previewPageSize.value
    ? {
        width: `${previewPageSize.value.width * previewScale.value}px`,
        height: `${previewPageSize.value.height * previewScale.value}px`,
      }
    : undefined,
);
let renderedPixelPerPt: number | undefined;
watch(
  previewPixelPerPt,
  useDebounceFn((pixelPerPt: number) => {
    // Nothing to render again until the first page is shown.
    if (renderedPixelPerPt === undefined || previewInProgress.value) return;
    if (pixelPerPt !== renderedPixelPerPt) void updatePreview({ page: currentPage.value });
  }, 300),
);

function onPreviewWheel(event: WheelEvent) {
  if (!event.ctrlKey) return;
  event.preventDefault();
  previewZoom.value = wheelPdfPreviewZoom(previewZoomPercent.value, event.deltaY);
}

const previewInProgress = ref(false);
async function updatePreview(options?: { template?: string; page?: number }) {
  previewInProgress.value = true;
  try {
    if (options?.template !== undefined) {
      const { output, diagnostics } = await service.compileDocument(options.template);
      if (output !== null) totalPages.value = output;

      typstEditor.value?.setDiagnostics(diagnostics);
    }
    if (options?.page !== undefined) {
      const pixelPerPt = previewPixelPerPt.value;
      const rendered = await service.preview(options.page - 1, pixelPerPt);
      if (rendered) {
        renderedPixelPerPt = pixelPerPt;
        previewPageSize.value = { width: rendered.width / pixelPerPt, height: rendered.height / pixelPerPt };
      }
    }
  } catch (err) {
    LoggerService.error(`Failed to update the PDF preview: ${err}`);
  } finally {
    previewInProgress.value = false;
  }
}

const exportInProgress = ref(false);
const documentExported = refAutoReset(false, 1000);
const allExported = refAutoReset(false, 1000);

/**
 * The SKU and the title for the PDF file names.
 * Without a saved SKU, the one the pattern info suggests from the names; without a title, the tab (file) name.
 */
function exportNames() {
  const { id, info } = patternStore.pattern;
  const tabTitle = patternFileStore.openedPatterns.find((p) => p.id === id)?.title ?? "";
  const title = ownPatternTitle(info.title) || stripPatternExtension(tabTitle);
  const { meta } = suggestPatternMeta(readPatternMeta(pdf.value.files), tabTitle, info.title);
  return { sku: meta.sku, title };
}

/** The base of the PDF file names: the SKU, or the pattern title. */
function fileBaseName() {
  const { sku, title } = exportNames();
  return pdfFileBaseName(sku, title);
}

/** Exports the last compiled document as PDF bytes, or reports the failure and returns `null`. */
async function renderPdf(label: string) {
  const { output, diagnostics } = await service.export();
  if (output === null) LoggerService.error(`Failed to export pattern as PDF (${label}): ${diagnostics}`);
  return output;
}

async function writeFile(handle: FileSystemFileHandle, data: Uint8Array) {
  const writable = await handle.createWritable();
  // @ts-expect-error `Uint8Array` works just fine here.
  await writable.write(data);
  await writable.close();
}

async function exportDocument() {
  const handle = await filePicker.save({
    suggestedName: pdfFileName(fileBaseName(), outputSettings.value.paper),
    types: filePicker.filters.pdf,
    id: filePicker.ids.pdf,
  });
  if (!handle) return;

  try {
    exportInProgress.value = true;

    const output = await renderPdf(handle.name);
    if (output === null) {
      toast.add({ color: "error", title: fluent.$t("pattern-export-failure"), duration: 3000 });
      return;
    }
    await writeFile(handle, output);

    documentExported.value = true;

    MetricsService.capturePatternExportedAsPdf();
  } catch (err) {
    LoggerService.error(`Failed to export pattern as PDF: ${err}`);
    toast.add({ color: "error", title: fluent.$t("pattern-export-failure"), duration: 3000 });
  } finally {
    exportInProgress.value = false;
  }
}

/** Passes the output settings to the Typst world only, without changing the pattern. */
async function loadOutputSettings(settings: PdfOutputSettings, studio = false) {
  await service.removeFile(PDF_OUTPUT_SETTINGS_FILE_NAME);
  await service.addFiles(PdfAsset.serialize([createPdfOutputSettingsAsset(settings, studio)]));
}

async function fileExists(dir: FileSystemDirectoryHandle, name: string) {
  try {
    await dir.getFileHandle(name);
    return true;
  } catch {
    return false;
  }
}

/**
 * Asks for a folder and creates the one of the pattern, `<SKU> <title>`, inside it.
 * Returns `null` if the user cancelled, or didn't let the existing files be overwritten.
 */
async function openExportFolder(fileNames: string[]) {
  const parent = await filePicker.directory({ id: filePicker.ids.pdf });
  if (!parent) return null;

  const { sku, title } = exportNames();
  const dir = await parent.getDirectoryHandle(pdfFolderName(sku, title), { create: true });
  const existing: string[] = [];
  for (const name of fileNames) if (await fileExists(dir, name)) existing.push(name);
  if (existing.length) {
    const accepted = await confirm.open(
      fluent.$ta("pdf-export-export-all-overwrite", { files: existing.join(", "), folder: dir.name }),
    ).result;
    if (!accepted) return null;
  }
  return dir;
}

/** Exports the document for every paper size (A4, US Letter, one page) into a folder, named by the SKU. */
async function exportAll() {
  const base = fileBaseName();
  const files = PDF_PAPERS.map((paper) => ({ paper, name: pdfFileName(base, paper) }));
  const dir = await openExportFolder(files.map((file) => file.name));
  if (!dir) return;

  const current = outputSettings.value;
  const failed: string[] = [];
  try {
    exportInProgress.value = true;
    for (const file of files) {
      await loadOutputSettings(switchPdfPaper(current, file.paper));
      // The export takes the last compiled document, so compile it with the settings of this paper first.
      const compiled = await service.compileDocument(pdf.value.template);
      const output = compiled.output === null ? null : await renderPdf(file.name);
      if (compiled.output === null)
        LoggerService.error(`Failed to compile ${file.name}: ${JSON.stringify(compiled.diagnostics)}`);
      if (output === null) {
        failed.push(file.name);
        continue;
      }
      await writeFile(await dir.getFileHandle(file.name, { create: true }), output);
      LoggerService.info(`Exported ${file.name} (${output.length} bytes) to ${dir.name}`);
      MetricsService.capturePatternExportedAsPdf();
    }
  } catch (err) {
    LoggerService.error(
      `Failed to export all PDF files: ${err}${err instanceof Error && err.stack ? `\n${err.stack}` : ""}`,
    );
    failed.push(String(err));
  } finally {
    // The Typst world and the preview get the pattern's own settings back.
    await loadOutputSettings(current).catch(() => undefined);
    await updatePreview({ template: pdf.value.template, page: currentPage.value });
    exportInProgress.value = false;
  }

  if (failed.length) {
    const { title, description } = fluent.$ta("pdf-export-export-all-failed") as { title: string; description: string };
    toast.add({ color: "error", duration: 10000, title, description: `${description} ${failed.join(", ")}` });
  } else {
    allExported.value = true;
    toast.add({
      color: "success",
      duration: 4000,
      title: fluent.$t("pdf-export-export-all-done", { count: files.length, folder: dir.name }),
    });
  }
}

const studioFolder = useStudioFolder();
const exportedForStudio = refAutoReset(false, 1000);
// The export saves the pattern, which only the window of the pattern can do.
const canExportForStudio = !detached && filePicker.canPickDirectory;

/**
 * Prepares the pattern for the studio: it must be saved in a file, and have a permanent ID.
 * Returns the folder for the export, or `null` if the user has cancelled.
 */
async function prepareStudioExport(dataFileName: string) {
  const { id } = patternStore.pattern;

  let accepted = false;
  if (!(await patternFileStore.getProjectFile(id))) {
    accepted = (await confirm.open(fluent.$ta("pdf-export-studio-save-first")).result) ?? false;
    if (!accepted || !(await patternFileStore.savePattern(id, true))) return null;
  }
  const file = await patternFileStore.getProjectFile(id);
  if (!file) return null;

  const isPatternDirty = () => patternFileStore.openedPatterns.find((p) => p.id === id)?.dirty ?? false;
  if (!accepted && (isDirty.value || isPatternDirty())) {
    accepted = (await confirm.open(fluent.$ta("pdf-export-studio-unsaved", { file: file.name })).result) ?? false;
    if (!accepted) return null;
  }

  const folder = await studioFolder.open(file);
  if (!folder) return null;

  // The ID may be missing in the file, but known from the previous export (e.g. the change was undone).
  const meta = readPatternMeta(pdf.value.files);
  const exportedId = readStudioPatternId((await readTextFile(folder, dataFileName)) ?? "");
  if (meta.patternId && exportedId && meta.patternId !== exportedId) {
    const overwrite = await confirm.open(fluent.$ta("pdf-export-studio-other-pattern", { file: dataFileName })).result;
    if (!overwrite) return null;
  }
  if (!meta.patternId) {
    const patternId = exportedId || crypto.randomUUID();
    pdf.value.files = withPatternMeta(pdf.value.files, { ...meta, patternId });
  }

  if (isDirty.value && !(await saveTemplate())) return null;
  if (isPatternDirty() && !(await patternFileStore.savePattern(id))) return null;
  return folder;
}

/** Draws the design on the fabric, without symbols, grid and rulers. */
async function renderStudioPreview(name: string): Promise<{ data: Uint8Array; preview: StudioPreview }> {
  const renderer = await PatternImageRenderer.create(patternStore.pattern, { designOnly: true });
  try {
    const canvas = await renderer.render();
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/png");
    });
    if (!blob) throw new Error("The image of the pattern is too large");
    const data = new Uint8Array(await blob.arrayBuffer());
    return { data, preview: { name, sha256: await sha256Hex(data), width: canvas.width, height: canvas.height } };
  } finally {
    renderer.destroy();
  }
}

/** Exports raw chart pages, a picture of the design and a data file for SoftGrid Studio, next to the pattern file. */
async function exportForStudio() {
  const base = fileBaseName();
  const dataFileName = studioDataFileName(base);
  const current = outputSettings.value;
  let worldChanged = false;
  try {
    exportInProgress.value = true;
    const folder = await prepareStudioExport(dataFileName);
    if (!folder) return;

    // Everything is rendered before the first file is written, so a failure leaves the previous export as it was.
    const files: FolderFile[] = [];
    const documents: StudioPdfFile[] = [];
    worldChanged = true;
    for (const paper of PDF_PAPERS) {
      const name = studioPdfFileName(base, paper);
      await loadOutputSettings(studioPdfSettings(current, paper), true);
      // Always the default template: the studio adds the style of the collection on its own.
      const { output, diagnostics } = await service.compileDocument(defaultTemplate);
      if (output === null) throw new Error(`${name}: ${JSON.stringify(diagnostics)}`);
      const data = await renderPdf(name);
      if (data === null) throw new Error(`${name}: the PDF was not created`);
      files.push({ name, data });
      documents.push({ name, paper, sha256: await sha256Hex(data), pages: studioPages(await service.pageRoles()) });
    }

    const { data: previewData, preview } = await renderStudioPreview(studioPreviewFileName(base));
    files.push({ name: preview.name, data: previewData });

    const { sku, title } = exportNames();
    const data = createStudioData({
      meta: { ...readPatternMeta(pdf.value.files), sku },
      title,
      app: `embroiderly ${__APP_VERSION__}`,
      exportedAt: new Date(),
      fabric: patternStore.pattern.fabric,
      colors: await service.colorUsage(),
      files: documents,
      preview,
    });
    // The data file goes last: it confirms the whole set.
    files.push({ name: dataFileName, data: new TextEncoder().encode(JSON.stringify(data, null, 2)) });
    await writeFilesInOrder(folder, files);

    LoggerService.info(`Exported ${files.length} files for the studio (${base})`);
    MetricsService.capturePatternExportedAsPdf();
    exportedForStudio.value = true;
    toast.add({
      color: "success",
      duration: 4000,
      title: fluent.$t("pdf-export-export-all-done", { count: files.length, folder: folder.name }),
    });
  } catch (err) {
    LoggerService.error(`Failed to export for the studio: ${err}`);
    const message = fluent.$ta("pdf-export-studio-failed") as { title: string; description: string };
    const reason = err instanceof Error ? err.message : String(err);
    toast.add({
      color: "error",
      duration: 10000,
      title: message.title,
      description: `${message.description} ${reason}`,
    });
  } finally {
    // The Typst world and the preview get the pattern's own settings back.
    if (worldChanged) {
      await loadOutputSettings(current).catch(() => undefined);
      await updatePreview({ template: pdf.value.template, page: currentPage.value });
    }
    exportInProgress.value = false;
  }
}

/** Renders a page of the last compiled document as an image: 300 dpi, or less if the page is huge. */
async function renderPageImage(page: number, format: PageImageFormat) {
  const size = await service.pageSize(page - 1);
  if (!size) throw new Error(`No page ${page}`);
  const dpi = pageImageDpi(size);
  const image = await service.exportImage(page - 1, {
    format,
    pixelPerPt: dpiToPixelPerPt(dpi),
    transparent: format === "png",
  });
  if (!image) throw new Error(`No page ${page}`);
  return { data: withImageDpi(image, format, dpi), dpi };
}

/** Saves the previewed page as an image, or all pages into a folder. */
async function exportImages({ format, allPages }: { format: PageImageFormat; allPages: boolean }) {
  const total = totalPages.value ?? 1;
  const pages = allPages ? Array.from({ length: total }, (_, index) => index + 1) : [currentPage.value];
  const base = fileBaseName();
  const files = pages.map((page) => ({
    page,
    name: pageImageFileName(base, outputSettings.value.paper, page, total, format),
  }));

  try {
    let folder = "";
    let getHandle: (name: string) => Promise<FileSystemFileHandle>;
    if (allPages) {
      const dir = await openExportFolder(files.map((file) => file.name));
      if (!dir) return;
      folder = dir.name;
      getHandle = (name) => dir.getFileHandle(name, { create: true });
    } else {
      const handle = await filePicker.save({
        suggestedName: files[0]!.name,
        types: filePicker.filters[format],
        id: filePicker.ids.pdf,
      });
      if (!handle) return;
      getHandle = () => Promise.resolve(handle);
    }

    exportInProgress.value = true;
    let lowestDpi = Infinity;
    for (const { page, name } of files) {
      const { data, dpi } = await renderPageImage(page, format);
      await writeFile(await getHandle(name), data);
      lowestDpi = Math.min(lowestDpi, dpi);
    }

    toast.add({
      color: "success",
      duration: 4000,
      title: allPages
        ? fluent.$t("pdf-export-export-all-done", { count: files.length, folder })
        : fluent.$t("pdf-export-image-saved", { dpi: lowestDpi }),
    });
  } catch (err) {
    LoggerService.error(`Failed to export pages as images: ${err}`);
    toast.add({ color: "error", title: fluent.$t("pattern-export-failure"), duration: 3000 });
  } finally {
    exportInProgress.value = false;
  }
}

const outputSettings = computed({
  get: () => readPdfOutputSettings(pdf.value.files),
  set: (settings: PdfOutputSettings) => void applyOutputSettings(settings),
});
const templateUsesSettings = computed(() => templateUsesOutputSettings(pdf.value.template));

// Design fields of the template (`template-fields.json`): the pattern's own file wins over the preset's.
const designGroups = computed(() => readPdfDesignFields(pdf.value.files, activePreset.value?.files ?? []));
const designImages = computed(() =>
  pdfDesignImageNames(
    activePreset.value?.files ?? [],
    activePreset.value?.images ?? [],
    pdf.value.files,
    pdf.value.images,
  ),
);
const designValues = computed({
  get: () => outputSettings.value.design,
  set: (design: PdfDesignValues) => {
    outputSettings.value = { ...outputSettings.value, design };
  },
});

/** Stores the output settings as a PDF asset and passes them to the Typst world. */
async function applyOutputSettings(value: PdfOutputSettings) {
  // Keeps the profile of the current paper in step with the changed page and scale values.
  const settings = normalizePdfOutputSettings(value);
  const asset = createPdfOutputSettingsAsset(settings);

  const index = pdf.value.files.findIndex((file) => file.fileName === PDF_OUTPUT_SETTINGS_FILE_NAME);
  if (index === -1) pdf.value.files.push(asset);
  else pdf.value.files.splice(index, 1, asset);

  await service.removeFile(PDF_OUTPUT_SETTINGS_FILE_NAME);
  await service.addFiles(PdfAsset.serialize([asset]));

  if (activePreset.value && presetRef.value) {
    presetRef.value = { ...presetRef.value, overrides: diffPdfSettings(activePreset.value.settings, settings) };
    writePresetRef();
  }

  await updatePreviewDebounced();
}
const updatePreviewDebounced = useDebounceFn(
  () => updatePreview({ template: pdf.value.template, page: currentPage.value }),
  500,
);

// Presets: templates with their assets and settings, kept in the app library and shared by patterns.
const builtinPreset = createBuiltinPdfPreset(defaultTemplate);
const library = new PdfPresetLibrary(new OpfsPdfPresetStorage(), builtinPreset);

const presets = ref<PdfPreset[]>([builtinPreset]);
/** The preset of the pattern; `undefined` when the pattern has its own template. */
const activePreset = shallowRef<PdfPreset>();
const presetRef = ref<PdfPresetRef>();
/** The preset version the pattern was saved with, when the library has a newer one. */
const outdatedPresetVersion = ref<number>();
const presetVersions = ref<PdfPresetVersionInfo[]>([]);
const presetBusy = ref(false);
/** The preset assets currently loaded into the Typst world (the pattern's own assets with the same names win). */
let loadedPresetAssets = { files: [] as string[], fonts: [] as string[] };

const fabric = computed(() => patternStore.pattern.fabric);
const sortedPresets = computed(() => sortPdfPresets(presets.value, fabric.value.width, fabric.value.height));
const matchingPresetIds = computed(() =>
  presets.value
    .filter((preset) => preset.rule.minSize > 0 || preset.rule.maxSize > 0)
    .filter((preset) => pdfPresetMatches(preset.rule, fabric.value.width, fabric.value.height))
    .map((preset) => preset.id),
);
const overridesCount = computed(() => countPdfOverrides(presetRef.value?.overrides ?? {}));

watch(
  () => pdf.value.template,
  (template) => {
    if (!activePreset.value || !presetRef.value) return;
    const templateOverride = template !== activePreset.value.template;
    if (templateOverride === presetRef.value.templateOverride) return;
    presetRef.value = { ...presetRef.value, templateOverride };
    writePresetRef();
  },
);

/** Stores the preset reference in the pattern's PDF assets. */
function writePresetRef() {
  const asset = activePreset.value && presetRef.value ? createPdfPresetRefAsset(presetRef.value) : undefined;
  pdf.value.files = replacePdfFile(pdf.value.files, PDF_PRESET_REF_FILE_NAME, asset);
}

/** Sets the output settings without touching the preset reference. */
async function setOutputSettings(value: PdfOutputSettings) {
  const settings = normalizePdfOutputSettings(value);
  const asset = createPdfOutputSettingsAsset(settings);
  pdf.value.files = replacePdfFile(pdf.value.files, PDF_OUTPUT_SETTINGS_FILE_NAME, asset);
  await service.removeFile(PDF_OUTPUT_SETTINGS_FILE_NAME);
  await service.addFiles(PdfAsset.serialize([asset]));
}

/** Swaps the preset assets in the Typst world. */
async function loadPresetAssets(preset?: PdfPreset) {
  const ownFiles = new Set([...pdf.value.files, ...pdf.value.images].map((asset) => asset.fileName));
  const ownFonts = new Set(pdf.value.fonts.map((asset) => asset.fileName));

  for (const name of loadedPresetAssets.files) if (!ownFiles.has(name)) await service.removeFile(name);
  for (const name of loadedPresetAssets.fonts) if (!ownFonts.has(name)) await service.removeFont(name);

  const files = preset ? [...preset.files, ...preset.images].filter((asset) => !ownFiles.has(asset.fileName)) : [];
  const fonts = preset ? preset.fonts.filter((asset) => !ownFonts.has(asset.fileName)) : [];
  if (files.length) await service.addFiles(PdfAsset.serialize(files));
  if (fonts.length) await service.addFonts(PdfAsset.serialize(fonts));
  loadedPresetAssets = { files: files.map((a) => a.fileName), fonts: fonts.map((a) => a.fileName) };
}

async function refreshPresets() {
  try {
    presets.value = await library.list();
  } catch (err) {
    LoggerService.error(`Failed to load the PDF presets: ${err}`);
    presets.value = [builtinPreset];
  }
  const id = activePreset.value?.id;
  presetVersions.value = id ? await library.versions(id).catch(() => []) : [];
}

/**
 * Resolves the preset of the pattern when the dialog opens.
 * A pattern without a preset reference whose template is the default one uses the built-in preset.
 */
async function resolvePatternPreset() {
  await refreshPresets();

  const stored = readPdfPresetRef(pdf.value.files);
  let preset: PdfPreset | undefined;
  if (stored) {
    preset = presets.value.find((p) => p.id === stored.id);
    if (!preset) {
      toast.add({ color: "warning", duration: 5000, ...fluent.$ta("pdf-export-preset-missing", { id: stored.id }) });
      return;
    }
  } else if (!pdf.value.template.trim() || pdf.value.template === defaultTemplate) {
    preset = builtinPreset;
    // A pattern that hasn't been set up yet gets the preset of its size, if the library has one.
    const own = diffPdfSettings(builtinPreset.settings, readPdfOutputSettings(pdf.value.files));
    const untouched = Object.keys(own).length === 0;
    const bySize = untouched ? pickPdfPresetBySize(presets.value, fabric.value.width, fabric.value.height) : undefined;
    if (bySize) {
      preset = bySize;
      pdf.value.files = replacePdfFile(pdf.value.files, PDF_OUTPUT_SETTINGS_FILE_NAME);
      toast.add({
        color: "info",
        duration: 4000,
        title: fluent.$t("pdf-export-preset-picked-by-size", { name: bySize.name }),
      });
    }
  } else {
    return;
  }

  const hasSettings = pdf.value.files.some((file) => file.fileName === PDF_OUTPUT_SETTINGS_FILE_NAME);
  const current = readPdfOutputSettings(pdf.value.files);
  const overrides = stored ? stored.overrides : hasSettings ? diffPdfSettings(preset.settings, current) : {};
  activePreset.value = preset;
  presetRef.value = {
    id: preset.id,
    version: preset.version,
    overrides,
    templateOverride: stored?.templateOverride ?? false,
  };
  outdatedPresetVersion.value = stored && stored.version < preset.version ? stored.version : undefined;

  pdf.value.files = replacePdfFile(
    pdf.value.files,
    PDF_OUTPUT_SETTINGS_FILE_NAME,
    createPdfOutputSettingsAsset(applyPdfOverrides(preset.settings, overrides)),
  );
  if (!presetRef.value.templateOverride) pdf.value.template = preset.template;
  writePresetRef();
  presetVersions.value = await library.versions(preset.id).catch(() => []);
}

/** Applies a preset to the pattern, dropping the pattern's own changes of the settings and the template. */
async function applyPreset(preset: PdfPreset) {
  activePreset.value = preset;
  presetRef.value = { id: preset.id, version: preset.version, overrides: {}, templateOverride: false };
  outdatedPresetVersion.value = undefined;
  writePresetRef();
  pdf.value.template = preset.template;
  await setOutputSettings({ ...preset.settings });
  await loadPresetAssets(preset);
  presetVersions.value = await library.versions(preset.id).catch(() => []);
  await updatePreview({ template: pdf.value.template, page: currentPage.value });
}

/** Detaches the pattern from its preset: the pattern gets its own copy of the template and the assets. */
function detachPreset() {
  const preset = activePreset.value;
  if (!preset) return;
  pdf.value.files = mergePdfAssets(preset.files, pdf.value.files);
  pdf.value.fonts = mergePdfAssets(preset.fonts, pdf.value.fonts);
  pdf.value.images = mergePdfAssets(preset.images, pdf.value.images);
  activePreset.value = undefined;
  presetRef.value = undefined;
  outdatedPresetVersion.value = undefined;
  loadedPresetAssets = { files: [], fonts: [] };
  writePresetRef();
}

async function selectPreset(id: string) {
  if (id === (activePreset.value?.id ?? CUSTOM_PDF_PRESET_VALUE)) return;
  if (id === CUSTOM_PDF_PRESET_VALUE) return detachPreset();

  const preset = presets.value.find((p) => p.id === id);
  if (!preset) return;

  const hasOwnChanges = !activePreset.value || overridesCount.value > 0 || (presetRef.value?.templateOverride ?? false);
  if (hasOwnChanges) {
    const accepted = await confirm.open(fluent.$ta("pdf-export-preset-select-confirmation")).result;
    if (!accepted) return;
  }
  await applyPreset(preset);
}

/** The preset made of the current state: the template, the settings and the assets added in this dialog. */
function composePreset(base: PdfPreset, rule: PdfPresetRule): PdfPreset {
  const ownFiles = pdf.value.files.filter((asset) => !isGeneratedPdfFile(asset.fileName));
  return {
    ...base,
    rule,
    template: pdf.value.template,
    settings: readPdfOutputSettings(pdf.value.files),
    files: mergePdfAssets(base.files, ownFiles),
    fonts: mergePdfAssets(base.fonts, pdf.value.fonts),
    images: mergePdfAssets(base.images, pdf.value.images),
  };
}

/** After the preset took the pattern's own assets, the pattern doesn't keep copies of them. */
function moveOwnAssetsToPreset() {
  pdf.value.files = pdf.value.files.filter((asset) => isGeneratedPdfFile(asset.fileName));
  pdf.value.fonts = [];
  pdf.value.images = [];
}

async function withPresetBusy(action: () => Promise<void>, failureMessage: string) {
  presetBusy.value = true;
  try {
    await action();
  } catch (err) {
    LoggerService.error(`${failureMessage}: ${err}${err instanceof Error && err.stack ? `\n${err.stack}` : ""}`);
    // Show the error itself, so that it can be reported without digging into the logs.
    const { title, description } = fluent.$ta("pdf-export-preset-failed") as { title: string; description: string };
    toast.add({ color: "error", duration: 10000, title, description: `${description} ${failureMessage}: ${err}` });
  } finally {
    presetBusy.value = false;
  }
}

async function updatePreset(rule: PdfPresetRule) {
  const preset = activePreset.value;
  if (!preset) return;
  await withPresetBusy(async () => {
    const saved = await library.save(composePreset(preset, rule));
    moveOwnAssetsToPreset();
    await refreshPresets();
    await applyPreset(saved);
    toast.add({
      color: "success",
      duration: 2000,
      title: fluent.$t("pdf-export-preset-updated", { version: saved.version }),
    });
  }, "Failed to update the PDF preset");
}

async function saveAsNewPreset(name: string, rule: PdfPresetRule) {
  const base = activePreset.value ?? { ...builtinPreset, files: [], fonts: [], images: [] };
  await withPresetBusy(async () => {
    const saved = await library.saveAsNew(composePreset(base, rule), name);
    moveOwnAssetsToPreset();
    await refreshPresets();
    await applyPreset(saved);
  }, "Failed to save the PDF preset");
}

async function resetToPreset() {
  const preset = activePreset.value;
  if (!preset) return;
  const accepted = await confirm.open(fluent.$ta("pdf-export-preset-reset-confirmation")).result;
  if (!accepted) return;
  await applyPreset(preset);
}

async function importPreset() {
  const handle = await filePicker.open({ types: filePicker.filters.pdfPreset, id: filePicker.ids.pdfPreset });
  if (!handle) return;
  await withPresetBusy(async () => {
    const data = new Uint8Array(await (await handle.getFile()).arrayBuffer());
    LoggerService.info(`Importing PDF preset from ${handle.name} (${data.length} bytes)`);
    let result;
    try {
      result = await library.import(data);
    } catch (err) {
      if (err instanceof InvalidPdfPresetError) {
        LoggerService.warn(`Not a PDF preset (${handle.name}, ${data.length} bytes): ${err.message}`);
        toast.add({ color: "error", duration: 3000, ...fluent.$ta("pdf-export-preset-invalid-file") });
        return;
      }
      throw err;
    }
    if (result.status === "outdated") {
      const accepted = await confirm.open(
        fluent.$ta("pdf-export-preset-import-outdated", { name: result.preset.name, version: result.preset.version }),
      ).result;
      if (!accepted) return;
      result = await library.import(data, { force: true });
    }
    await refreshPresets();
    // The pattern of this preset picks up the new version right away.
    if (activePreset.value?.id === result.preset.id) await reloadActivePreset();
    toast.add({
      color: "success",
      duration: 2000,
      title: fluent.$t("pdf-export-preset-imported", { name: result.preset.name, version: result.preset.version }),
    });
  }, "Failed to import the PDF preset");
}

/** Re-applies the latest version of the active preset, keeping the pattern's own changes. */
async function reloadActivePreset() {
  const id = activePreset.value?.id;
  const current = presetRef.value;
  const preset = presets.value.find((p) => p.id === id);
  if (!preset || !current) return;
  activePreset.value = preset;
  presetRef.value = { ...current, version: preset.version };
  writePresetRef();
  if (!current.templateOverride) pdf.value.template = preset.template;
  await setOutputSettings(applyPdfOverrides(preset.settings, current.overrides));
  await loadPresetAssets(preset);
  presetVersions.value = await library.versions(preset.id).catch(() => []);
  await updatePreview({ template: pdf.value.template, page: currentPage.value });
}

async function exportPreset() {
  const preset = activePreset.value;
  if (!preset) return;
  const handle = await filePicker.save({
    suggestedName: `${preset.name}-v${preset.version}.${PDF_PRESET_FILE_EXTENSION}`,
    types: filePicker.filters.pdfPreset,
    id: filePicker.ids.pdfPreset,
  });
  if (!handle) return;
  await withPresetBusy(async () => {
    // Pack first, so that a packing failure doesn't leave an empty file behind.
    const data = packPdfPreset(preset);
    LoggerService.info(`Exporting PDF preset ${preset.id} v${preset.version} (${data.length} bytes) to ${handle.name}`);
    const writable = await handle.createWritable();
    // @ts-expect-error `Uint8Array` works just fine here.
    await writable.write(data);
    await writable.close();
    toast.add({
      color: "success",
      duration: 2000,
      title: fluent.$t("pdf-export-preset-exported", { name: handle.name }),
    });
  }, "Failed to export the PDF preset");
}

async function renamePreset(name: string) {
  const preset = activePreset.value;
  if (!preset) return;
  await withPresetBusy(async () => {
    await library.rename(preset.id, name);
    await refreshPresets();
    await reloadActivePreset();
  }, "Failed to rename the PDF preset");
}

async function duplicatePreset(name: string) {
  const preset = activePreset.value;
  if (!preset) return;
  await withPresetBusy(async () => {
    const saved = await library.saveAsNew(preset, name);
    await refreshPresets();
    const current = presetRef.value;
    // The copy keeps the pattern's own changes on top of it.
    activePreset.value = saved;
    presetRef.value = {
      id: saved.id,
      version: saved.version,
      overrides: current?.overrides ?? {},
      templateOverride: current?.templateOverride ?? false,
    };
    writePresetRef();
    presetVersions.value = await library.versions(saved.id).catch(() => []);
  }, "Failed to duplicate the PDF preset");
}

async function deletePreset() {
  const preset = activePreset.value;
  if (!preset) return;
  const accepted = await confirm.open(fluent.$ta("pdf-export-preset-delete-confirmation", { name: preset.name }))
    .result;
  if (!accepted) return;
  await withPresetBusy(async () => {
    // The pattern keeps working: it gets its own copy of the template and the assets.
    detachPreset();
    await library.delete(preset.id);
    await refreshPresets();
  }, "Failed to delete the PDF preset");
}

async function restorePresetVersion(version: number) {
  const preset = activePreset.value;
  if (!preset) return;
  const accepted = await confirm.open(fluent.$ta("pdf-export-preset-restore-confirmation", { version })).result;
  if (!accepted) return;
  await withPresetBusy(async () => {
    await library.restore(preset.id, version);
    await refreshPresets();
    await reloadActivePreset();
  }, "Failed to restore the PDF preset version");
}

async function resetTemplate() {
  const accepted = await confirm.open(fluent.$ta("pdf-export-output-reset-template-confirmation")).result;
  if (!accepted) return;
  pdf.value.template = defaultTemplate;
}

const saveInProgress = ref(false);
const templateSaved = refAutoReset(false, 1000);
/** Returns whether the PDF was saved. */
async function saveTemplate() {
  try {
    saveInProgress.value = true;

    const saved = clonePdf(pdf.value);
    await (save ?? patternStore.updatePatternPdf)(saved);
    savedPdf.value = clonePdf(saved);

    templateSaved.value = true;
    return true;
  } catch (err) {
    LoggerService.error(`Failed to save Typst template: ${err}`);
    toast.add({ color: "error", duration: 3000, ...fluent.$ta("pdf-export-save-template-failed") });
    return false;
  } finally {
    saveInProgress.value = false;
  }
}

async function loadFonts(fonts: string[]) {
  const results = await Promise.allSettled(
    fonts.map(async (resource) => {
      // Text fonts bundled within the app.
      if (resource.startsWith("/fonts/")) {
        return new PdfAsset({
          fileName: resource.slice(7),
          content: new Uint8Array((await fetch(resource).then((r) => r.arrayBuffer())) as ArrayBuffer),
        });
      }

      // Symbol fonts uploaded into the app by the user.
      return new PdfAsset({
        fileName: `${resource}.ttf`,
        content: await patternFiles.loadFontContent(resource),
      });
    }),
  );

  const { succeededFonts, failedFonts } = results.reduce<{ succeededFonts: PdfAsset[]; failedFonts: string[] }>(
    (acc, result, index) => {
      if (result.status === "fulfilled") {
        acc.succeededFonts.push(result.value);
        return acc;
      }

      const fontName = fonts[index]!;

      acc.failedFonts.push(fontName);
      LoggerService.error(`Failed to load symbol font "${fontName}": ${result.reason}`);

      return acc;
    },
    { succeededFonts: [], failedFonts: [] },
  );

  if (failedFonts.length) {
    const failedFontsMessage = fluent.$ta("canvas-symbol-fonts-load-failure", { fonts: failedFonts.join(", ") });
    const { title, description } = failedFontsMessage as { title: string; description: string };
    toast.add({ title, description, color: "error" });
  }

  return succeededFonts;
}

async function addAssets(type: TypstAssetType, assets: PdfAsset[]) {
  const data = PdfAsset.serialize(assets);
  switch (type) {
    case "file": {
      await service.addFiles(data);
      pdf.value.files.push(...assets);
      break;
    }

    case "font": {
      await service.addFonts(data);
      pdf.value.fonts.push(...assets);
      break;
    }

    case "image": {
      await service.addFiles(data);
      pdf.value.images.push(...assets);
      break;
    }
  }
  await updatePreview({ template: pdf.value.template, page: currentPage.value });
}

async function removeAsset(type: TypstAssetType, index: number, fileName: string) {
  switch (type) {
    case "file": {
      await service.removeFile(fileName);
      pdf.value.files.splice(index, 1);

      // The template always expects the output settings, so fall back to the defaults.
      if (fileName === PDF_OUTPUT_SETTINGS_FILE_NAME) {
        await service.addFiles(
          PdfAsset.serialize([createPdfOutputSettingsAsset(structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS))]),
        );
      }
      // The same for the pattern metadata.
      if (fileName === PATTERN_META_FILE_NAME) {
        await service.addFiles(PdfAsset.serialize([createPatternMetaAsset({ ...DEFAULT_PATTERN_META })]));
      }
      break;
    }

    case "font": {
      await service.removeFont(fileName);
      pdf.value.fonts.splice(index, 1);
      break;
    }

    case "image": {
      await service.removeFile(fileName);
      pdf.value.images.splice(index, 1);
      break;
    }
  }
  await updatePreview({ template: pdf.value.template, page: currentPage.value });
}

onMounted(async () => {
  await resolvePatternPreset();
  savedPdf.value = clonePdf(initialState?.saved ?? pdf.value);
  const presetFiles = activePreset.value ? [...activePreset.value.files, ...activePreset.value.images] : [];
  const presetFonts = activePreset.value?.fonts ?? [];
  loadedPresetAssets = {
    files: presetFiles.map((asset) => asset.fileName),
    fonts: presetFonts.map((asset) => asset.fileName),
  };

  const pattern = await patternEditor.loadPattern(patternStore.pattern.id);
  const baseFonts = await loadFonts([
    "/fonts/FixelVariable.ttf",
    "/fonts/FixelVariableItalic.ttf",
    // A monospaced font (metrically compatible with Courier New) for the legend, as in Pattern Maker's charts:
    // Pattern Keeper reads thread numbers from the legend by the columns of this layout.
    "/fonts/LiberationMono-Regular.ttf",
    "/fonts/LiberationMono-Bold.ttf",
    ...patternStore.pattern.palette.usedSymbolFonts,
  ]);

  await service.init(
    canvas.value!.transferControlToOffscreen(),
    pattern,
    PdfAsset.serialize([
      await patternFileStore
        .exportPattern(patternStore.pattern.id, "oxs")
        .then((content) => new PdfAsset({ fileName: "pattern.oxs", content })),
      // The pattern's own assets go after the preset ones, so that they win.
      ...presetFiles,
      ...pdf.value.files,
      ...pdf.value.images,
      // The thread use is always calculated from the current pattern and the floss usage window settings.
      createPdfFlossUsageAsset(patternStore.pattern, {
        ...DEFAULT_FLOSS_ESTIMATE_SETTINGS,
        ...settingsStore.flossEstimate,
      }),
      // The template always expects the output settings, so provide the defaults if they have not been saved yet.
      ...(pdf.value.files.some((file) => file.fileName === PDF_OUTPUT_SETTINGS_FILE_NAME)
        ? []
        : [createPdfOutputSettingsAsset(structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS))]),
      // The pattern metadata is edited in the "Pattern Information" dialog; the template expects it too.
      ...(pdf.value.files.some((file) => file.fileName === PATTERN_META_FILE_NAME)
        ? []
        : [createPatternMetaAsset({ ...DEFAULT_PATTERN_META })]),
    ]),
    PdfAsset.serialize([...baseFonts, ...presetFonts, ...pdf.value.fonts]),
  );

  await updatePreview({ template: pdf.value.template, page: currentPage.value });
});

onUnmounted(() => service.destroy());

const canDetach = __TAURI__ && !detached;
const detaching = ref(false);
/** Continues the export in a window of its own, so the pattern can be edited in the meantime. */
async function detach() {
  detaching.value = true;
  try {
    const { id } = patternStore.pattern;
    await openToolWindow({
      kind: "pdf-export",
      patternId: id,
      title: patternFileStore.openedPatterns.find((p) => p.id === id)?.title ?? "",
      pdf: PatternPdf.serialize(clonePdf(pdf.value)),
      savedPdf: PatternPdf.serialize(clonePdf(savedPdf.value)),
    });
    // The unsaved changes are in the new window now.
    forceClosing = true;
    open.value = false;
  } catch (error) {
    LoggerService.error(`Failed to move the PDF export to a new window: ${error}`);
    toast.add({ color: "error", title: fluent.$t("tool-window-open-failure") });
  } finally {
    detaching.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open" fullscreen :dismissible="false" :title="$t('pdf-export')" :class="$style.dialog">
    <template #headerActions>
      <Button
        v-if="outdated"
        icon="refresh"
        :label="$t('tool-window-refresh')"
        data-testid="pdf-export-refresh"
        @click="emit('refresh', { pdf: clonePdf(pdf), saved: clonePdf(savedPdf) })"
      />
      <Button
        v-if="canDetach"
        icon="window-move"
        color="neutral"
        variant="outline"
        :loading="detaching"
        :label="$t('tool-window-open')"
        data-testid="pdf-export-detach"
        @click="detach"
      />
    </template>
    <template #close>
      <Button
        icon="close"
        color="neutral"
        variant="outline"
        :label="$t('pdf-export-close')"
        data-testid="pdf-export-close"
      />
    </template>
    <template #headerTrailing><DialogWindowControls /></template>

    <template #body>
      <div :class="$style.aside">
        <ToolToggle
          :model-value="typstEditorStateStore.activeAsideBlock === TypstEditorAsideBlock.Assets"
          icon="file-storage"
          :tooltip="$t('pdf-export-assets')"
          :tooltip-options="{ side: 'right' }"
          @update:model-value="typstEditorStateStore.toggleAsideBlock(TypstEditorAsideBlock.Assets)"
        />

        <Separator />

        <ToolToggleGroup
          v-model="typstEditorStateStore.viewMode"
          orientation="vertical"
          :items="[
            {
              icon: 'code',
              value: TypstEditorViewMode.Code,
              tooltip: $t('pdf-export-view-mode-code'),
            },
            {
              icon: 'split-view',
              value: TypstEditorViewMode.SplitView,
              tooltip: $t('pdf-export-view-mode-split-view'),
            },
            {
              icon: 'visibility',
              value: TypstEditorViewMode.Preview,
              tooltip: $t('pdf-export-view-mode-preview'),
            },
          ]"
          :tooltip-options="{ side: 'right' }"
        />

        <ToolToggle
          :model-value="typstEditorStateStore.activeAsideBlock === TypstEditorAsideBlock.Output"
          icon="rulers"
          :tooltip="$t('pdf-export-output')"
          :tooltip-options="{ side: 'right' }"
          @update:model-value="typstEditorStateStore.toggleAsideBlock(TypstEditorAsideBlock.Output)"
        />

        <ToolToggle
          :model-value="typstEditorStateStore.activeAsideBlock === TypstEditorAsideBlock.Settings"
          icon="settings"
          :tooltip="$t('pdf-export-settings')"
          :tooltip-options="{ side: 'right' }"
          style="margin-top: auto"
          @update:model-value="typstEditorStateStore.toggleAsideBlock(TypstEditorAsideBlock.Settings)"
        />
      </div>

      <TypstAssets
        v-if="typstEditorStateStore.activeAsideBlock === TypstEditorAsideBlock.Assets"
        v-bind="pdf"
        :class="$style.asideBlock"
        @add-assets="addAssets"
        @remove-asset="removeAsset"
      />

      <div v-if="typstEditorStateStore.activeAsideBlock === TypstEditorAsideBlock.Output" :class="$style.asideBlock">
        <PdfPresetPanel
          :presets="sortedPresets"
          :matching-ids="matchingPresetIds"
          :active="activePreset"
          :overrides="overridesCount"
          :template-override="presetRef?.templateOverride ?? false"
          :outdated-version="outdatedPresetVersion"
          :versions="presetVersions"
          :busy="presetBusy"
          @select="selectPreset"
          @update="updatePreset"
          @save-as-new="saveAsNewPreset"
          @reset="resetToPreset"
          @import="importPreset"
          @export="exportPreset"
          @rename="renamePreset"
          @duplicate="duplicatePreset"
          @delete="deletePreset"
          @restore="restorePresetVersion"
        />
        <PdfOutputSettingsBlock
          v-model="outputSettings"
          :template-uses-settings="templateUsesSettings"
          :show-reset-template="!activePreset"
          @reset-template="resetTemplate"
        />
        <PdfDesignSettings
          v-if="designGroups.length"
          v-model="designValues"
          :groups="designGroups"
          :images="designImages"
        />
      </div>

      <TypstSettings
        v-if="typstEditorStateStore.activeAsideBlock === TypstEditorAsideBlock.Settings"
        v-model="typstEditorStateStore.settings"
        :class="$style.asideBlock"
      />

      <div :class="$style.toolbar">
        <TypstToolbar
          v-if="typstEditorStateStore.viewMode !== TypstEditorViewMode.Preview"
          :current-selection="currentSelection"
          :images="pdf.images.map((asset) => asset.fileName)"
          @toggle-heading="typstEditor?.toggleHeading"
          @toggle-bold-text="typstEditor?.toggleBoldText"
          @toggle-italic-text="typstEditor?.toggleItalicText"
          @toggle-underlined-text="typstEditor?.toggleUnderlinedText"
          @toggle-bulleted-list="typstEditor?.toggleBulletedList"
          @toggle-numbered-list="typstEditor?.toggleNumberedList"
          @insert-link="typstEditor?.insertLink"
          @insert-image="typstEditor?.insertImage"
          @insert-table="typstEditor?.insertTable"
          @attach-pattern-oxs="typstEditor?.attachPatternOxs"
        />

        <Button
          :loading="saveInProgress"
          variant="outline"
          :icon="templateSaved ? 'check' : 'save'"
          :label="$t('pdf-export-save-template')"
          style="margin-left: auto"
          @click="async () => void (await saveTemplate())"
        />

        <Button
          :loading="exportInProgress"
          :icon="documentExported ? 'check' : 'download'"
          :label="$t('pdf-export-export-document')"
          @click="exportDocument"
        />

        <Button
          v-if="filePicker.canPickDirectory"
          :loading="exportInProgress"
          variant="outline"
          :icon="allExported ? 'check' : 'download'"
          :label="$t('pdf-export-export-all')"
          :title="$t('pdf-export-export-all-hint')"
          data-testid="pdf-export-all"
          @click="exportAll"
        />

        <Button
          v-if="canExportForStudio"
          :loading="exportInProgress"
          variant="outline"
          :icon="exportedForStudio ? 'check' : 'download'"
          :label="$t('pdf-export-studio')"
          :title="$t('pdf-export-studio-hint')"
          data-testid="pdf-export-studio"
          @click="exportForStudio"
        />

        <PdfImageExport
          :total-pages="totalPages"
          :loading="exportInProgress"
          :can-export-all="filePicker.canPickDirectory"
          @export="exportImages"
        />
      </div>

      <Splitter direction="horizontal" :class="$style.splitter">
        <SplitterPanel v-show="typstEditorStateStore.viewMode !== TypstEditorViewMode.Preview" :min-size="10">
          <TypstEditor
            ref="typst-editor"
            v-model="pdf.template"
            :dark="isDark"
            :settings="typstEditorStateStore.settings"
            @selection-change="currentSelection = $event"
          />
        </SplitterPanel>

        <SplitterPanel
          v-show="typstEditorStateStore.viewMode !== TypstEditorViewMode.Code"
          :min-size="10"
          :class="$style.previewPanel"
        >
          <BlockUI :blocked="previewInProgress" :class="$style.previewContent">
            <Progress v-if="previewInProgress" size="sm" :class="$style.previewProgress" />
            <div ref="preview-viewport" :class="$style.previewViewport" @wheel="onPreviewWheel">
              <canvas ref="canvas" :style="canvasStyle"></canvas>
            </div>
          </BlockUI>

          <div :class="$style.previewFooter">
            <PdfPreviewZoomControls v-model="previewZoom" :percent="previewZoomPercent" :class="$style.previewZoom" />
            <PdfScreenCalibration v-model="pxPerInch" :calibrated="isCalibrated" @reset="resetCalibration" />
            <Pagination
              v-model:page="currentPage"
              show-edges
              :total="totalPages"
              :items-per-page="1"
              :class="$style.previewPagination"
            />
          </div>
        </SplitterPanel>
      </Splitter>
    </template>
  </Dialog>
</template>

<style module>
.dialog[data-slot="content"] > [data-slot="body"] {
  overflow: hidden;
  display: grid;
  grid-template: "aside settings toolbar" auto "aside settings main" minmax(0, 1fr) / auto auto 1fr;

  padding: 0;
}

.toolbar {
  display: flex;
  grid-area: toolbar;
  flex-wrap: wrap;
  gap: calc(var(--spacing) * 2);
  align-items: center;
  justify-content: flex-end;

  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 4);
  border-bottom: 1px solid var(--border-color-default);
}

.aside {
  display: flex;
  grid-area: aside;
  flex-direction: column;
  gap: calc(var(--spacing) * 2);

  height: 100%;
  padding: calc(var(--spacing) * 2.5) calc(var(--spacing) * 2);
  border-right: 1px solid var(--border-color-default);
}

.aside-block {
  overflow-y: auto;
  grid-area: settings;

  width: var(--container-xs);
  height: 100%;

  /* Scroll the side panel itself rather than stretching the whole dialog (and the preview). */
  min-height: 0;
  border-right: 1px solid var(--border-color-default);
}

.splitter {
  grid-area: main;
}

.preview-panel {
  display: flex;
  flex-direction: column;

  align-items: center;
  justify-content: space-between;

  width: 100%;
  height: 100%;

  /* Ensure the panel doesn't overflow its parent container. */
  min-height: 0;
}

.preview-content {
  position: relative;

  /* Allow the canvas wrapper to absorb remaining space while allowing shrinking. */
  flex: 1 1 0%;

  width: 100%;
  min-height: 0;
}

.preview-viewport {
  overflow: auto;
  display: flex;

  width: 100%;
  height: 100%;
  padding: calc(var(--spacing) * 4);

  canvas {
    flex-shrink: 0;

    /* Centered while smaller than the viewport; scrollable from the top-left corner when larger. */
    margin: auto;
  }
}

.preview-progress {
  position: absolute;
  top: 0;

  border-radius: 0;
}

.preview-footer {
  overflow: auto;
  display: flex;
  column-gap: calc(var(--spacing) * 4);
  align-items: center;

  width: 100%;
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 4);
  border-top: 1px solid var(--border-color-default);
}

.preview-zoom {
  flex-shrink: 0;
}

.preview-pagination {
  width: fit-content;
  margin: 0 auto;
}
</style>
