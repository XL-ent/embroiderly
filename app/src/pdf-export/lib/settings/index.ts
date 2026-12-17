import { PdfAsset } from "~/lib/pattern/";

import { sanitizePdfDesignValues } from "../design/";
import type { PdfDesignValues } from "../design/";

/**
 * The name of the file through which the output settings are passed to the Typst template.
 * The template reads it with `json("export-settings.json")`.
 */
export const PDF_OUTPUT_SETTINGS_FILE_NAME = "export-settings.json";

export const PDF_PAPERS = ["a4", "us-letter", "fit"] as const;
export type PdfPaper = (typeof PDF_PAPERS)[number];

/**
 * How the chart is scaled:
 * - `percent`: `scale` percent of the real size of the stitched pattern;
 * - `mm`: every cell is `cellSize` millimeters.
 *
 * Older versions also had `fit` (frames fill the page); it duplicated the `fit` paper and is read as `percent`.
 */
export type PdfScaleMode = "percent" | "mm";

const PDF_SCALE_MODES: ReadonlySet<string> = new Set(["percent", "mm"]);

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

  /** Values of the template's design fields (see `template-fields.json`), by field key. */
  design: PdfDesignValues;

  /**
   * The page and scale settings of every paper size, so that switching the paper brings back its own values.
   * The profile of the current `paper` always equals the top-level values. The template doesn't read it.
   */
  profiles: PdfPaperProfiles;
}

/** The settings that are kept per paper size: the page layout, the chart scale and which charts to include. */
export const PDF_PAPER_PROFILE_KEYS = [
  "margin",
  "placement",
  "overlap",
  "scaleMode",
  "scale",
  "cellSize",
  "colorChart",
  "monoChart",
] as const;
export type PdfPaperProfileKey = (typeof PDF_PAPER_PROFILE_KEYS)[number];
export type PdfPaperProfile = Pick<PdfOutputSettings, PdfPaperProfileKey>;
export type PdfPaperProfiles = Record<PdfPaper, PdfPaperProfile>;

export function isPdfPaperProfileKey(key: string): key is PdfPaperProfileKey {
  return (PDF_PAPER_PROFILE_KEYS as readonly string[]).includes(key);
}

/** The page and scale values of the settings, i.e. the profile of their current paper. */
export function pickPdfPaperProfile(settings: Pick<PdfOutputSettings, PdfPaperProfileKey>): PdfPaperProfile {
  return Object.fromEntries(PDF_PAPER_PROFILE_KEYS.map((key) => [key, settings[key]])) as unknown as PdfPaperProfile;
}

const DEFAULT_FLAT_SETTINGS = {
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
  design: {},
} as const satisfies Omit<PdfOutputSettings, "profiles">;

export const DEFAULT_PDF_OUTPUT_SETTINGS: Readonly<PdfOutputSettings> = Object.freeze({
  ...DEFAULT_FLAT_SETTINGS,
  profiles: Object.fromEntries(
    PDF_PAPERS.map((paper) => [paper, pickPdfPaperProfile(DEFAULT_FLAT_SETTINGS)]),
  ) as unknown as PdfPaperProfiles,
});

const decoder = new TextDecoder();
const encoder = new TextEncoder();

/** Reads the output settings from the PDF assets, falling back to defaults for anything missing or invalid. */
export function readPdfOutputSettings(files: PdfAsset[]): PdfOutputSettings {
  const file = files.find((asset) => asset.fileName === PDF_OUTPUT_SETTINGS_FILE_NAME);
  if (!file) return structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS);

  try {
    return normalizePdfOutputSettings(JSON.parse(decoder.decode(file.content)) as PdfOutputSettingsInput);
  } catch {
    return structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS);
  }
}

/** Input of `normalizePdfOutputSettings`: any part of the settings, with any part of the profiles. */
export type PdfOutputSettingsInput = Partial<Omit<PdfOutputSettings, "profiles">> & {
  profiles?: Partial<Record<PdfPaper, Partial<PdfPaperProfile>>>;
};

function normalizeFlat(settings: Record<string, unknown>) {
  const merged: Record<string, unknown> = { ...DEFAULT_FLAT_SETTINGS, ...settings };
  // Keep only the known keys, so that settings of older versions (e.g., `fitToPage`) don't linger.
  const flat = Object.fromEntries(Object.keys(DEFAULT_FLAT_SETTINGS).map((key) => [key, merged[key]])) as Omit<
    PdfOutputSettings,
    "profiles"
  >;
  if (!PDF_SCALE_MODES.has(flat.scaleMode)) flat.scaleMode = DEFAULT_FLAT_SETTINGS.scaleMode;
  if (!(PDF_PAPERS as readonly string[]).includes(flat.paper)) flat.paper = DEFAULT_FLAT_SETTINGS.paper;
  flat.design = sanitizePdfDesignValues(flat.design);
  return flat;
}

/**
 * Fills missing keys with defaults and drops unknown ones.
 * The top-level page and scale values win over the profile of the current paper;
 * papers without a profile (settings of older versions) get the top-level values.
 */
export function normalizePdfOutputSettings(settings: PdfOutputSettingsInput): PdfOutputSettings {
  if (typeof settings !== "object" || settings === null) return structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS);
  const flat = normalizeFlat(settings);
  const stored = typeof settings.profiles === "object" && settings.profiles !== null ? settings.profiles : {};
  const profiles = Object.fromEntries(
    PDF_PAPERS.map((paper) => {
      const profile = paper === flat.paper ? {} : (stored[paper] ?? {});
      return [paper, pickPdfPaperProfile(normalizeFlat({ ...flat, ...profile }))];
    }),
  ) as unknown as PdfPaperProfiles;
  return { ...flat, profiles };
}

/** Switches the paper, bringing back the page and scale values of the new paper. */
export function switchPdfPaper(settings: PdfOutputSettings, paper: PdfPaper): PdfOutputSettings {
  const current = normalizePdfOutputSettings(settings);
  if (current.paper === paper) return current;
  return normalizePdfOutputSettings({ ...current, ...current.profiles[paper], paper });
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
