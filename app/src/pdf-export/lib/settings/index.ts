import { isEqual } from "es-toolkit";

import { PdfAsset } from "~/lib/pattern/";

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
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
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

  /** Values that the pattern's own template reads by key. The dialog doesn't edit them, only keeps them. */
  design: Record<string, unknown>;

  /**
   * The page and scale settings of every paper size, so that switching the paper brings back its own values.
   * The profile of the current `paper` always equals the top-level values. The template doesn't read it.
   */
  profiles: PdfPaperProfiles;
}

export const PDF_MARGIN_KEYS = ["marginTop", "marginRight", "marginBottom", "marginLeft"] as const;

/** The settings that are kept per paper size: the page layout, the chart scale and which charts to include. */
export const PDF_PAPER_PROFILE_KEYS = [
  ...PDF_MARGIN_KEYS,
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

/** The page and scale values of the settings, i.e. the profile of their current paper. */
export function pickPdfPaperProfile(settings: Pick<PdfOutputSettings, PdfPaperProfileKey>): PdfPaperProfile {
  return Object.fromEntries(PDF_PAPER_PROFILE_KEYS.map((key) => [key, settings[key]])) as unknown as PdfPaperProfile;
}

/**
 * Fill the gaps in saved settings: these were the defaults when the settings without some of the keys were saved.
 * Don't change them, otherwise the charts of old patterns will change too.
 */
const MISSING_SETTINGS = {
  paper: "a4",
  marginTop: 25,
  marginRight: 25,
  marginBottom: 25,
  marginLeft: 25,
  placement: "top-left",
  overlap: 3,
  scaleMode: "percent",
  scale: 150,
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

/** The one-page file is in color only by default. */
function defaultMonoChart(paper: PdfPaper) {
  return paper !== "fit";
}

/**
 * Page margins in millimeters. SoftGrid Studio puts its own header and footer in them, so the chart must not go closer
 * than 12 mm to the edge. When changing them, increase `SETTINGS_VERSION` and teach `isUntouched` the former value.
 */
const DEFAULT_MARGIN = 15;

/** The settings of a pattern that has none of its own. */
const DEFAULT_FLAT_SETTINGS = {
  ...MISSING_SETTINGS,
  paper: "us-letter",
  scaleMode: "mm",
  cellSize: 2.3,
  labelSize: 7,
  majorLineColor: "800080",
  majorLineWidth: 0.3,
  centerLineColor: "FF0000",
} as const satisfies Omit<PdfOutputSettings, "profiles">;

function createDefaults(margin: number): PdfOutputSettings {
  const flat = {
    ...DEFAULT_FLAT_SETTINGS,
    marginTop: margin,
    marginRight: margin,
    marginBottom: margin,
    marginLeft: margin,
  };
  return {
    ...flat,
    profiles: Object.fromEntries(
      PDF_PAPERS.map((paper) => [
        paper,
        pickPdfPaperProfile({
          ...flat,
          cellSize: paper === "a4" ? 2.25 : flat.cellSize,
          monoChart: defaultMonoChart(paper),
        }),
      ]),
    ) as unknown as PdfPaperProfiles,
  };
}

export const DEFAULT_PDF_OUTPUT_SETTINGS: Readonly<PdfOutputSettings> = Object.freeze(createDefaults(DEFAULT_MARGIN));

/** Saved with the settings. Those without a version may hold the former default margins, 12 mm. */
const SETTINGS_VERSION = 2;

/** Whether the saved settings are just the defaults of an older version, so they are not a choice of the user. */
function isUntouched(settings: PdfOutputSettings, version: unknown) {
  // The dialog used to save the settings even if nothing was changed.
  if (isEqual(settings, normalizePdfOutputSettings({ paper: settings.paper, design: settings.design }))) return true;
  // The same margins saved by the current version are chosen on purpose.
  if (version !== undefined) return false;
  return isEqual(settings, { ...switchPdfPaper(createDefaults(12), settings.paper), design: settings.design });
}

const decoder = new TextDecoder();
const encoder = new TextEncoder();

/** Reads the output settings from the PDF assets, or gives the defaults if there are none or they are invalid. */
export function readPdfOutputSettings(files: PdfAsset[]): PdfOutputSettings {
  const file = files.find((asset) => asset.fileName === PDF_OUTPUT_SETTINGS_FILE_NAME);
  if (!file) return structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS);

  try {
    const saved = JSON.parse(decoder.decode(file.content)) as PdfOutputSettingsInput & { version?: number };
    const settings = normalizePdfOutputSettings(saved);
    if (isUntouched(settings, saved.version)) {
      return { ...switchPdfPaper(DEFAULT_PDF_OUTPUT_SETTINGS, settings.paper), design: settings.design };
    }
    return settings;
  } catch {
    return structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS);
  }
}

/** Settings of older versions had one margin for all sides of the page. */
interface LegacyMargin {
  margin?: number;
}

/** Input of `normalizePdfOutputSettings`: any part of the settings, with any part of the profiles. */
export type PdfOutputSettingsInput = Partial<Omit<PdfOutputSettings, "profiles">> &
  LegacyMargin & {
    profiles?: Partial<Record<PdfPaper, Partial<PdfPaperProfile> & LegacyMargin>>;
  };

/** Replaces the single `margin` of older versions with the margins of every side that isn't set on its own. */
function expandLegacyPdfMargin<T extends object>(settings: T): Omit<T, "margin"> {
  const { margin, ...rest } = settings as T & { margin?: unknown };
  if (typeof margin !== "number") return rest;
  return { ...Object.fromEntries(PDF_MARGIN_KEYS.map((key) => [key, margin])), ...rest } as Omit<T, "margin">;
}

function normalizeFlat(settings: object) {
  const merged: Record<string, unknown> = { ...MISSING_SETTINGS, ...expandLegacyPdfMargin(settings) };
  // Keep only the known keys, so that settings of older versions (e.g., `fitToPage`) don't linger.
  const flat = Object.fromEntries(Object.keys(MISSING_SETTINGS).map((key) => [key, merged[key]])) as Omit<
    PdfOutputSettings,
    "profiles"
  >;
  if (!PDF_SCALE_MODES.has(flat.scaleMode)) flat.scaleMode = MISSING_SETTINGS.scaleMode;
  if (!(PDF_PAPERS as readonly string[]).includes(flat.paper)) flat.paper = MISSING_SETTINGS.paper;
  if (typeof flat.design !== "object" || flat.design === null || Array.isArray(flat.design)) flat.design = {};
  return flat;
}

/**
 * Fills missing keys (see `MISSING_SETTINGS`) and drops unknown ones.
 * The top-level page and scale values win over the profile of the current paper;
 * papers without a profile (settings of older versions) get the top-level values,
 * except that the monochrome chart of the one-page file is off unless its own profile turns it on.
 */
export function normalizePdfOutputSettings(settings: PdfOutputSettingsInput): PdfOutputSettings {
  if (typeof settings !== "object" || settings === null) return structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS);
  const flat = normalizeFlat(settings);
  flat.monoChart = settings.monoChart ?? defaultMonoChart(flat.paper);
  const stored = typeof settings.profiles === "object" && settings.profiles !== null ? settings.profiles : {};
  const profiles = Object.fromEntries(
    PDF_PAPERS.map((paper) => {
      const profile = paper === flat.paper ? {} : expandLegacyPdfMargin(stored[paper] ?? {});
      let { monoChart } = flat;
      if (paper !== flat.paper) monoChart = defaultMonoChart(paper) && (settings.monoChart ?? true);
      return [paper, pickPdfPaperProfile(normalizeFlat({ ...flat, monoChart, ...profile }))];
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

/**
 * Creates the PDF asset that carries the output settings into the Typst world.
 * @param studio Makes the default template leave only the chart and the legend, for SoftGrid Studio. Never saved.
 */
export function createPdfOutputSettingsAsset(settings: PdfOutputSettings, studio = false): PdfAsset {
  // Templates of older versions read a single `margin`: give them the largest one.
  const margin = Math.max(...PDF_MARGIN_KEYS.map((key) => settings[key]));
  const content = { ...settings, margin, version: SETTINGS_VERSION, ...(studio && { studio }) };
  return new PdfAsset({
    fileName: PDF_OUTPUT_SETTINGS_FILE_NAME,
    content: encoder.encode(JSON.stringify(content, null, 2)),
  });
}

/** Whether the template reads the output settings, i.e. whether changing them has any effect. */
export function templateUsesOutputSettings(template: string) {
  return template.includes(PDF_OUTPUT_SETTINGS_FILE_NAME);
}
