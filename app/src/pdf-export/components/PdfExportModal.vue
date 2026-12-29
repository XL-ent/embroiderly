<script setup lang="ts">
import { PdfExportService } from "@embroiderly/pdf-export";
import {
  BlockUI,
  Button,
  Checkbox,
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

import { refAutoReset, useDebounceFn, useDevicePixelRatio, useElementSize, until } from "@vueuse/core";
import { isEqual } from "es-toolkit";
import { ref, computed, nextTick, onMounted, onUnmounted, shallowRef, toRaw, watch, useTemplateRef } from "vue";

import DialogWindowControls from "~/components/DialogWindowControls.vue";
import { useEditor, useEditorModals, useFilePicker, useI18n } from "~/composables/";
import { DEFAULT_FLOSS_ESTIMATE_SETTINGS, Pattern, PatternPdf, PdfAsset } from "~/lib/pattern/";
import { LoggerService, MetricsService } from "~/services/";
import { useSettingsStore } from "~/settings/";
import { usePatternFileStore, usePatternStore } from "~/stores/";
import { openToolWindow } from "~/utils/tool-windows.ts";

import { useScreenResolution } from "../composables/useScreenResolution.ts";
import { useStudioFolder } from "../composables/useStudioFolder.ts";
import {
  BUILTIN_PDF_TEMPLATE,
  defaultPdfTemplateAssets,
  loadDefaultPdfTemplate,
  withDefaultPdfTemplate,
  withoutDefaultPdfTemplate,
} from "../lib/default-template/";
import { pdfFileName, pdfFolderName } from "../lib/file-names/";
import { createPdfFlossUsageAsset } from "../lib/floss-usage/";
import { loadPdfFonts } from "../lib/fonts.ts";
import { dpiToPixelPerPt, pageImageDpi, pageImageFileName, withImageDpi } from "../lib/image-export/";
import type { PageImageFormat } from "../lib/image-export/";
import type { PdfExportState } from "../lib/merge/";
import {
  DEFAULT_PATTERN_META,
  PATTERN_META_FILE_NAME,
  createPatternMetaAsset,
  patternExportNames,
  readPatternMeta,
  withPatternMeta,
} from "../lib/meta/";
import {
  POINTS_PER_INCH,
  createPageWheel,
  pdfPreviewPixelPerPt,
  pdfPreviewScale,
  wheelPdfPreviewZoom,
} from "../lib/preview-zoom/";
import type { PdfPreviewZoom } from "../lib/preview-zoom/";
import {
  PDF_OUTPUT_SETTINGS_FILE_NAME,
  DEFAULT_PDF_OUTPUT_SETTINGS,
  createPdfOutputSettingsAsset,
  normalizePdfOutputSettings,
  readPdfOutputSettings,
  templateUsesOutputSettings,
} from "../lib/settings/";
import type { PdfOutputSettings } from "../lib/settings/";
import { renderStudioSnapshot } from "../lib/studio/export.ts";
import { findKnownFolder, findStudioExport, readTextFile, writeFilesInOrder } from "../lib/studio/files.ts";
import { readStudioPatternId, studioDataFileName } from "../lib/studio/index.ts";
import { runStudioExport } from "../lib/studio/queue.ts";
import { isSharedFolder } from "../lib/studio/work-folder.ts";
import {
  useTypstEditorStateStore,
  TypstEditorViewMode,
  TypstEditorAsideBlock,
} from "../stores/useTypstEditorStateStore.ts";

import PdfImageExport from "./PdfImageExport.vue";
import PdfOutputSettingsBlock from "./PdfOutputSettings.vue";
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
 * The state of the PDF as it was saved in the pattern, or as it was when the dialog opened.
 * Putting in the default template on open is not a change the user has to save.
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
  useDebounceFn((page) => updatePreview({ page }), 100),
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

const pageWheel = createPageWheel();
/** `Ctrl` + wheel zooms the preview, the wheel alone scrolls the page and then turns to the next or the previous one. */
async function onPreviewWheel(event: WheelEvent) {
  if (event.ctrlKey) {
    event.preventDefault();
    previewZoom.value = wheelPdfPreviewZoom(previewZoomPercent.value, event.deltaY);
    return;
  }

  // The page being turned is not rendered yet.
  if (!event.deltaY || previewInProgress.value) return;
  const viewport = event.currentTarget as HTMLElement;
  const step = pageWheel(event.deltaY, viewport, event.timeStamp);
  const target = currentPage.value + step;
  if (!step || target < 1 || target > (totalPages.value ?? 1)) return;

  event.preventDefault();
  currentPage.value = target;
  // Continue from the edge at which the page starts in this direction.
  await until(previewInProgress).toBe(true, { timeout: 1000 });
  await until(previewInProgress).toBe(false);
  await nextTick();
  viewport.scrollTop = step > 0 ? 0 : viewport.scrollHeight;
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

/** The SKU, the title and the base of the PDF file names. */
function exportNames() {
  const { id, info } = patternStore.pattern;
  const tabTitle = patternFileStore.openedPatterns.find((p) => p.id === id)?.title ?? "";
  return patternExportNames(pdf.value.files, tabTitle, info.title);
}

/** The base of the PDF file names: the SKU, or the pattern title. */
const fileBaseName = () => exportNames().base;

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

const flossEstimate = () => ({ ...DEFAULT_FLOSS_ESTIMATE_SETTINGS, ...settingsStore.flossEstimate });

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

const modals = useEditorModals();
const studioFolder = useStudioFolder();
const exportedForStudio = refAutoReset(false, 1000);
// The export saves the pattern, which only the window of the pattern can do.
const canExportForStudio = !detached && filePicker.canPickDirectory;

/** Whether the pattern has a folder of its own, or was already exported from the folder it is in. */
async function hasOwnFolder(file: FileSystemFileHandle) {
  const folder = await findKnownFolder(file);
  if (!folder) return false;
  if (!(await isSharedFolder(folder))) return true;
  const { patternId } = readPatternMeta(pdf.value.files);
  return !!patternId && !!(await findStudioExport(folder, patternId));
}

/**
 * Offers to save the pattern (or a copy of it) in the folder of its collection.
 * Returns `undefined` if the user wants to keep the file where it is.
 */
async function saveToCollection(id: string, currentFile?: string): Promise<boolean | undefined> {
  const choice = await modals.saveToCollectionModal.open({ patternId: id, currentFile }).result;
  if (!choice) return false;
  if (choice === "elsewhere") return currentFile ? undefined : patternFileStore.savePattern(id, true, { quiet: true });

  // The dialog has its own copy of the metadata: take over what was typed just now.
  const { sku, collection } = readPatternMeta(patternStore.pattern.pdf.files);
  for (const target of [pdf.value, savedPdf.value]) {
    target.files = withPatternMeta(target.files, { ...readPatternMeta(target.files), sku, collection });
  }
  return await patternFileStore.savePattern(id, choice.handle, { quiet: true });
}

/**
 * Prepares the pattern for the studio: it must be saved in a file, and have a permanent ID.
 * Returns the folder for the export, or `null` if the user has cancelled.
 */
async function prepareStudioExport() {
  const { id } = patternStore.pattern;

  let accepted = false;
  const current = await patternFileStore.getProjectFile(id);
  if (!current || !(await hasOwnFolder(current))) {
    const saved = await saveToCollection(id, current?.name);
    if (saved === false) return null;
    accepted = saved ?? false;
  }
  const file = await patternFileStore.getProjectFile(id);
  if (!file) return null;

  const isPatternDirty = () => patternFileStore.openedPatterns.find((p) => p.id === id)?.dirty ?? false;
  if (!accepted && (isDirty.value || isPatternDirty())) {
    accepted = (await confirm.open(fluent.$ta("pdf-export-studio-unsaved", { file: file.name })).result) ?? false;
    if (!accepted) return null;
  }

  const target = await studioFolder.open(file);
  if (!target) return null;
  const { folder } = target;
  // The names may have been changed while saving.
  const dataFileName = studioDataFileName(fileBaseName());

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
  if (isPatternDirty() && !(await patternFileStore.savePattern(id, false, { quiet: true }))) return null;
  return target;
}

/** Exports raw chart pages, a picture of the design and a data file for SoftGrid Studio, next to the pattern file. */
async function exportForStudio() {
  const { id } = patternStore.pattern;
  try {
    exportInProgress.value = true;
    const target = await prepareStudioExport();
    if (!target) return;

    const names = exportNames();
    const data = await patternEditor.loadPattern(id);
    const oxs = await patternFileStore.exportPattern(id, "oxs");
    // It goes on in the background, even if the dialog is closed.
    await runStudioExport(id, async () => {
      try {
        const snapshot = { data, oxs, pattern: Pattern.deserialize(data), ...names };
        const files = await renderStudioSnapshot(snapshot, {
          flossEstimate: flossEstimate(),
          loadSymbolFont: (name) => patternFiles.loadFontContent(name),
        });
        await writeFilesInOrder(target.folder, files);
        reportStudioSuccess(files.length, target.name);
      } catch (err) {
        reportStudioFailure(err);
      }
    });
  } catch (err) {
    reportStudioFailure(err);
  } finally {
    exportInProgress.value = false;
  }
}

function reportStudioSuccess(count: number, folder: string) {
  LoggerService.info(`Exported ${count} files for the studio (${folder})`);
  MetricsService.capturePatternExportedAsPdf();
  exportedForStudio.value = true;
  toast.add({
    color: "success",
    duration: 4000,
    title: fluent.$t("pdf-export-export-all-done", { count, folder }),
  });
}

/** The export may take minutes, so the message waits for the user to come back. */
function reportStudioFailure(err: unknown) {
  LoggerService.error(`Failed to export for the studio: ${err}`);
  const message = fluent.$ta("pdf-export-studio-failed") as { title: string; description: string };
  const reason = err instanceof Error ? err.message : String(err);
  toast.add({
    color: "error",
    duration: Infinity,
    title: message.title,
    description: `${message.description} ${reason}`,
  });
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

  await updatePreviewDebounced();
}
const updatePreviewDebounced = useDebounceFn(
  () => updatePreview({ template: pdf.value.template, page: currentPage.value }),
  500,
);

/** The template of patterns that have none of their own. */
const defaultTemplate = shallowRef(BUILTIN_PDF_TEMPLATE);

async function resetTemplate() {
  const accepted = await confirm.open(fluent.$ta("pdf-export-output-reset-template-confirmation")).result;
  if (!accepted) return;
  pdf.value.template = defaultTemplate.value.template;
}

async function resetSettings() {
  const accepted = await confirm.open(fluent.$ta("pdf-export-output-reset-settings-confirmation")).result;
  if (!accepted) return;
  const { design } = outputSettings.value;
  await applyOutputSettings({ ...structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS), design });
}

/** Saves the settings, the template and its assets in the pattern. Returns whether they were saved. */
async function saveTemplate() {
  try {
    const saved = clonePdf(pdf.value);
    await (save ?? patternStore.updatePatternPdf)(withoutDefaultPdfTemplate(saved, defaultTemplate.value));
    savedPdf.value = clonePdf(saved);

    return true;
  } catch (err) {
    LoggerService.error(`Failed to save Typst template: ${err}`);
    toast.add({ color: "error", duration: 3000, ...fluent.$ta("pdf-export-save-template-failed") });
    return false;
  }
}

async function loadFonts() {
  const { fonts, failed } = await loadPdfFonts(patternStore.pattern.palette.usedSymbolFonts, (name) =>
    patternFiles.loadFontContent(name),
  );
  for (const { name, reason } of failed) LoggerService.error(`Failed to load font "${name}": ${reason}`);
  if (failed.length) {
    const names = failed.map(({ name }) => name).join(", ");
    const failedFontsMessage = fluent.$ta("canvas-symbol-fonts-load-failure", { fonts: names });
    const { title, description } = failedFontsMessage as { title: string; description: string };
    toast.add({ title, description, color: "error" });
  }
  return fonts;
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
  try {
    defaultTemplate.value = await loadDefaultPdfTemplate();
  } catch (err) {
    LoggerService.error(`Failed to load the default PDF template: ${err}`);
    toast.add({ color: "error", duration: 10000, ...fluent.$ta("pdf-export-default-template-failed") });
  }
  pdf.value = await withDefaultPdfTemplate(pdf.value, defaultTemplate.value);
  savedPdf.value = clonePdf(initialState?.saved ?? pdf.value);

  const pattern = await patternEditor.loadPattern(patternStore.pattern.id);
  const baseFonts = await loadFonts();
  const templateAssets = defaultPdfTemplateAssets(defaultTemplate.value, pdf.value);

  await service.init(
    canvas.value!.transferControlToOffscreen(),
    pattern,
    PdfAsset.serialize([
      await patternFileStore
        .exportPattern(patternStore.pattern.id, "oxs")
        .then((content) => new PdfAsset({ fileName: "pattern.oxs", content })),
      ...templateAssets.files,
      ...pdf.value.files,
      ...pdf.value.images,
      // The thread use is always calculated from the current pattern and the floss usage window settings.
      createPdfFlossUsageAsset(patternStore.pattern, flossEstimate()),
      // The template always expects the output settings, so provide the defaults if they have not been saved yet.
      ...(pdf.value.files.some((file) => file.fileName === PDF_OUTPUT_SETTINGS_FILE_NAME)
        ? []
        : [createPdfOutputSettingsAsset(structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS))]),
      // The pattern metadata is edited in the "Pattern Information" dialog; the template expects it too.
      ...(pdf.value.files.some((file) => file.fileName === PATTERN_META_FILE_NAME)
        ? []
        : [createPatternMetaAsset({ ...DEFAULT_PATTERN_META })]),
    ]),
    PdfAsset.serialize([...baseFonts, ...templateAssets.fonts, ...pdf.value.fonts]),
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
        <PdfOutputSettingsBlock
          v-model="outputSettings"
          :template-uses-settings="templateUsesSettings"
          :show-reset-template="pdf.template !== defaultTemplate.template"
          @reset-template="resetTemplate"
          @reset-settings="resetSettings"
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
          :loading="exportInProgress"
          :icon="documentExported ? 'check' : 'download'"
          :label="$t('pdf-export-export-document')"
          style="margin-left: auto"
          @click="exportDocument"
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
        <Checkbox
          v-if="canExportForStudio"
          v-model="settingsStore.other.exportForStudioOnSave"
          :label="$t('pdf-export-studio-on-save')"
          :title="$t('pdf-export-studio-on-save-hint')"
          data-testid="pdf-export-studio-on-save"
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
