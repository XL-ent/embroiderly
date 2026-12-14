import { PdfAsset } from "~/lib/pattern/";

/**
 * The name of the file through which the output settings are passed to the Typst template.
 * The template reads it with `json("export-settings.json")`.
 */
export const PDF_OUTPUT_SETTINGS_FILE_NAME = "export-settings.json";

export type PdfPaper = "a4" | "us-letter" | "fit";

export interface PdfOutputSettings {
  /** Paper size. `fit` puts the whole pattern on a single page sized to the chart. */
  paper: PdfPaper;
  /** Whether to scale chart frames to fill the page (ignored for the `fit` paper). */
  fitToPage: boolean;
  /** Chart scale in percent, where 100% is the real size of the stitched pattern for the fabric count. */
  scale: number;
  /** Whether to include the color chart. */
  colorChart: boolean;
  /** Whether to include the monochrome (symbols only) chart. */
  monoChart: boolean;
  /** How many rows/columns are repeated on adjacent pages. */
  overlap: number;
  /** Page margins around the content (chart, text), in millimeters. */
  margin: number;
  /** Size of the grid numbers around the chart, in points. It doesn't depend on the chart scale. */
  labelSize: number;
}

export const DEFAULT_PDF_OUTPUT_SETTINGS: Readonly<PdfOutputSettings> = Object.freeze({
  paper: "a4",
  fitToPage: true,
  scale: 100,
  colorChart: true,
  monoChart: true,
  overlap: 3,
  margin: 25,
  labelSize: 8,
});

const decoder = new TextDecoder();
const encoder = new TextEncoder();

/** Reads the output settings from the PDF assets, falling back to defaults for anything missing or invalid. */
export function readPdfOutputSettings(files: PdfAsset[]): PdfOutputSettings {
  const file = files.find((asset) => asset.fileName === PDF_OUTPUT_SETTINGS_FILE_NAME);
  if (!file) return { ...DEFAULT_PDF_OUTPUT_SETTINGS };

  try {
    const parsed = JSON.parse(decoder.decode(file.content)) as Partial<PdfOutputSettings>;
    return { ...DEFAULT_PDF_OUTPUT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_PDF_OUTPUT_SETTINGS };
  }
}

/** Creates the PDF asset that carries the output settings into the Typst world. */
export function createPdfOutputSettingsAsset(settings: PdfOutputSettings): PdfAsset {
  return new PdfAsset({
    fileName: PDF_OUTPUT_SETTINGS_FILE_NAME,
    content: encoder.encode(JSON.stringify(settings, null, 2)),
  });
}

/** Whether the template reads the output settings, i.e. whether changing them has any effect. */
export function templateUsesOutputSettings(template: string) {
  return template.includes(PDF_OUTPUT_SETTINGS_FILE_NAME);
}
