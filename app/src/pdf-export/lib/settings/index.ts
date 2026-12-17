import { PdfAsset } from "~/lib/pattern/";

/**
 * The name of the file through which the output settings are passed to the Typst template.
 * The template reads it with `json("export-settings.json")`.
 */
export const PDF_OUTPUT_SETTINGS_FILE_NAME = "export-settings.json";

export type PdfPaper = "a4" | "us-letter" | "fit";

/**
 * How the chart is scaled:
 * - `fit`: frames fill the page (ignored for the `fit` paper);
 * - `percent`: `scale` percent of the real size of the stitched pattern;
 * - `mm`: every cell is `cellSize` millimeters.
 */
export type PdfScaleMode = "fit" | "percent" | "mm";

/** Where the grid numbers are: along the outer edge of the pattern, or at the top and left of every page. */
export type PdfGridNumbers = "contour" | "frame";

export const PDF_PLACEMENTS = [
  "top-left",
  "top-center",
  "top-right",
  "center-left",
  "center",
  "center-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;

/** Where a chart frame sits on the page. */
export type PdfPlacement = (typeof PDF_PLACEMENTS)[number];

export interface PdfOutputSettings {
  /** Paper size. `fit` puts the whole pattern on a single page sized to the chart. */
  paper: PdfPaper;
  /** Page margins around the content (chart, text), in millimeters. */
  margin: number;
  /** Where a chart frame sits on the page. */
  placement: PdfPlacement;
  /** How many rows/columns are repeated on adjacent pages. */
  overlap: number;

  /** How the chart is scaled. */
  scaleMode: PdfScaleMode;
  /** Chart scale in percent, where 100% is the real size of the stitched pattern for the fabric count. */
  scale: number;
  /** Cell size in millimeters. */
  cellSize: number;

  /** Size of the grid numbers around the chart, in points. It doesn't depend on the chart scale. */
  labelSize: number;
  /** Where the grid numbers are. */
  gridNumbers: PdfGridNumbers;
  /** Grid line colors (hex, without `#`) and widths (millimeters on paper). */
  minorLineColor: string;
  minorLineWidth: number;
  majorLineColor: string;
  majorLineWidth: number;
  /** Whether to draw the horizontal and vertical center lines. The outline of the chart uses the same style. */
  centerLines: boolean;
  centerLineColor: string;
  centerLineWidth: number;

  /** Whether to include the color chart. */
  colorChart: boolean;
  /** Whether to include the monochrome (symbols only) chart. */
  monoChart: boolean;
}

export const DEFAULT_PDF_OUTPUT_SETTINGS: Readonly<PdfOutputSettings> = Object.freeze({
  paper: "a4",
  margin: 25,
  placement: "top-left",
  overlap: 3,
  scaleMode: "percent",
  scale: 100,
  cellSize: 2.5,
  labelSize: 8,
  gridNumbers: "contour",
  minorLineColor: "C8C8C8",
  minorLineWidth: 0.1,
  majorLineColor: "646464",
  majorLineWidth: 0.25,
  centerLines: true,
  centerLineColor: "000000",
  centerLineWidth: 0.5,
  colorChart: true,
  monoChart: true,
});

const decoder = new TextDecoder();
const encoder = new TextEncoder();

/** Reads the output settings from the PDF assets, falling back to defaults for anything missing or invalid. */
export function readPdfOutputSettings(files: PdfAsset[]): PdfOutputSettings {
  const file = files.find((asset) => asset.fileName === PDF_OUTPUT_SETTINGS_FILE_NAME);
  if (!file) return { ...DEFAULT_PDF_OUTPUT_SETTINGS };

  try {
    return normalizePdfOutputSettings(JSON.parse(decoder.decode(file.content)) as Partial<PdfOutputSettings>);
  } catch {
    return { ...DEFAULT_PDF_OUTPUT_SETTINGS };
  }
}

/** Fills missing keys with defaults and drops unknown ones. */
export function normalizePdfOutputSettings(settings: Partial<PdfOutputSettings>): PdfOutputSettings {
  if (typeof settings !== "object" || settings === null) return { ...DEFAULT_PDF_OUTPUT_SETTINGS };
  const merged: Record<string, unknown> = { ...DEFAULT_PDF_OUTPUT_SETTINGS, ...settings };
  // Keep only the known keys, so that settings of older versions (e.g., `fitToPage`) don't linger.
  const keys = Object.keys(DEFAULT_PDF_OUTPUT_SETTINGS);
  return Object.fromEntries(keys.map((key) => [key, merged[key]])) as unknown as PdfOutputSettings;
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
