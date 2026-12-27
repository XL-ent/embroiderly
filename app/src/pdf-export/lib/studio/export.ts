import { PdfExportService } from "@embroiderly/pdf-export";
import defaultTemplate from "@embroiderly/pdf-export/template.typ?raw";

import { PdfAsset } from "~/lib/pattern/";
import type { FlossEstimateSettings, Pattern } from "~/lib/pattern/";
import { PatternImageRenderer } from "~/lib/pixi/";

import { calculatePdfFlossUsage, createPdfFlossUsageAsset } from "../floss-usage/";
import { loadPdfFonts } from "../fonts.ts";
import { DEFAULT_PATTERN_META, PATTERN_META_FILE_NAME, createPatternMetaAsset, readPatternMeta } from "../meta/";
import type { PatternMeta } from "../meta/";
import {
  PDF_OUTPUT_SETTINGS_FILE_NAME,
  PDF_PAPERS,
  createPdfOutputSettingsAsset,
  readPdfOutputSettings,
} from "../settings/";
import type { PdfOutputSettings } from "../settings/";

import type { FolderFile } from "./files.ts";

import {
  createStudioData,
  sha256Hex,
  studioDataFileName,
  studioPages,
  studioPdfFileName,
  studioPdfSettings,
  studioPreviewFileName,
} from "./index.ts";
import type { StudioPdfFile, StudioPreview } from "./index.ts";

/** Draws the design on the fabric, without symbols, grid and rulers. */
async function renderPreview(pattern: Pattern, name: string): Promise<{ data: Uint8Array; preview: StudioPreview }> {
  const renderer = await PatternImageRenderer.create(pattern, { designOnly: true });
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

/**
 * Renders the whole export: raw chart pages of every paper size, a picture of the design and the data file.
 * Nothing is written, so a failure leaves the previous export as it was.
 *
 * The service must be initialized with the same pattern.
 */
async function createStudioFiles(source: {
  service: PdfExportService;
  pattern: Pattern;
  settings: PdfOutputSettings;
  meta: PatternMeta;
  title: string;
  /** The base of the file names. */
  base: string;
  flossEstimate: FlossEstimateSettings;
}): Promise<FolderFile[]> {
  const { service, pattern, base, flossEstimate } = source;

  const files: FolderFile[] = [];
  const documents: StudioPdfFile[] = [];
  for (const paper of PDF_PAPERS) {
    const name = studioPdfFileName(base, paper);
    const settings = createPdfOutputSettingsAsset(studioPdfSettings(source.settings, paper), true);
    await service.removeFile(PDF_OUTPUT_SETTINGS_FILE_NAME);
    await service.addFiles(PdfAsset.serialize([settings]));
    // Always the default template: the studio adds the style of the collection on its own.
    const compiled = await service.compileDocument(defaultTemplate);
    if (compiled.output === null) throw new Error(`${name}: ${JSON.stringify(compiled.diagnostics)}`);
    const { output: data, diagnostics } = await service.export();
    if (data === null) throw new Error(`${name}: ${JSON.stringify(diagnostics)}`);
    files.push({ name, data });
    documents.push({ name, paper, sha256: await sha256Hex(data), pages: studioPages(await service.pageRoles()) });
  }

  const { data: previewData, preview } = await renderPreview(pattern, studioPreviewFileName(base));
  files.push({ name: preview.name, data: previewData });

  // The colors of the export go in the order of the legend, the thread use in the order of the palette.
  const usage = calculatePdfFlossUsage(pattern, flossEstimate);
  const data = createStudioData({
    meta: source.meta,
    title: source.title,
    app: `embroiderly ${__APP_VERSION__}`,
    exportedAt: new Date(),
    fabric: pattern.fabric,
    colors: await service.colorUsage(),
    thread: {
      strands: usage.crossStrands,
      reserve: usage.reserve,
      counts: usage.counts,
      colors: pattern.palette.positions.map((index) => usage.colors[index]!),
    },
    files: documents,
    preview,
  });
  // The data file goes last: it confirms the whole set.
  files.push({ name: studioDataFileName(base), data: new TextEncoder().encode(JSON.stringify(data, null, 2)) });
  return files;
}

/** The pattern as it was at the moment of saving: the user may continue to edit it, or close it. */
export interface StudioSnapshot {
  data: Uint8Array;
  oxs: Uint8Array;
  pattern: Pattern;
  sku: string;
  title: string;
  /** The base of the file names. */
  base: string;
}

/**
 * Renders the whole export in a Typst world of its own.
 * The preview must not share it: a preview updated in the middle would replace the document which is being exported.
 */
export async function renderStudioSnapshot(
  { data, oxs, pattern, sku, title, base }: StudioSnapshot,
  options: { flossEstimate: FlossEstimateSettings; loadSymbolFont: (name: string) => Promise<Uint8Array> },
): Promise<FolderFile[]> {
  const { flossEstimate, loadSymbolFont } = options;
  const service = new PdfExportService();
  try {
    const { fonts, failed } = await loadPdfFonts(pattern.palette.usedSymbolFonts, loadSymbolFont);
    // Without the font the chart would have no symbols.
    if (failed.length) throw new Error(failed.map(({ name, reason }) => `${name}: ${reason}`).join(", "));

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
    return await createStudioFiles({
      service,
      pattern,
      settings: readPdfOutputSettings(files),
      meta: { ...readPatternMeta(files), sku },
      title,
      base,
      flossEstimate,
    });
  } finally {
    service.destroy();
  }
}
