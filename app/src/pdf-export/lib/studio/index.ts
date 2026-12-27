import type { ColorUsage, StitchCounts } from "@embroiderly/pdf-export";

import type { Fabric } from "~/lib/pattern/";

import { PDF_PAPER_FILE_SUFFIXES } from "../file-names/";
import type { PatternMeta } from "../meta/";
import { switchPdfPaper } from "../settings/";
import type { PdfOutputSettings, PdfPaper } from "../settings/";

/**
 * The export for SoftGrid Studio: raw chart pages of every paper size, a picture of the design and a data file.
 * The studio reads everything from the data file, and trusts a set only while all its checksums match.
 */

/** The folder of the export, next to the pattern file. Its files are overwritten by every export. */
export const STUDIO_FOLDER_NAME = "Export";

/** The version of the data file. The studio refuses the newer ones, so increase it only for incompatible changes. */
export const STUDIO_DATA_FORMAT = 1;

/** What a page of the PDF shows; set by the default template. */
export const STUDIO_PAGE_ROLES = ["chart-color", "chart-bw", "legend"] as const;
export type StudioPageRole = (typeof STUDIO_PAGE_ROLES)[number];

export interface StudioPdfFile {
  name: string;
  paper: PdfPaper;
  sha256: string;
  /** Pages are numbered from 1. */
  pages: { n: number; role: StudioPageRole }[];
}

export interface StudioPreview {
  name: string;
  sha256: string;
  /** The size in pixels. The picture shows exactly the fabric, without margins. */
  width: number;
  height: number;
}

export interface ThreadLength {
  meters: number;
  yards: number;
}

/** The thread use of a color. */
export interface StudioThreadUse extends ThreadLength {
  /** The same for every fabric count in `thread.counts`, in the same order. */
  byCount: ThreadLength[];
}

/** The content of `<SKU>-data.json`. */
export interface StudioData {
  format: number;
  patternId: string;
  /** ISO 8601, UTC. */
  exportedAt: string;
  app: string;
  /** What the user has typed in the pattern information. The studio takes it over once, when it meets the pattern. */
  hints: Pick<PatternMeta, "sku" | "collection" | "set" | "level" | "levelLabel" | "materials"> & { title: string };
  /** The size of the pattern in stitches. */
  grid: { width: number; height: number };
  fabric: { count: number; kind: string; color: string; rgb: string };
  /** Visible stitches by type. */
  stitches: StitchCounts;
  /**
   * How the thread use was calculated: strands for crosses, the reserve in percent,
   * and the Aida counts it is compared for. The studio only shows the numbers and never calculates them.
   */
  thread: { strands: number; reserve: number; counts: number[] };
  /** The threads in the order of the legend. */
  colors: {
    brand: string;
    code: string;
    name: string;
    rgb: string;
    /** All crosses of the color: full, petite, half and quarter ones. */
    stitches: number;
    counts: StitchCounts;
    /** The thread use on the fabric of the pattern and on every fabric count. */
    thread: StudioThreadUse;
  }[];
  files: StudioPdfFile[];
  preview: StudioPreview;
}

export function studioPdfFileName(base: string, paper: PdfPaper) {
  return `${base}-${PDF_PAPER_FILE_SUFFIXES[paper]}-chart.pdf`;
}

export function studioPreviewFileName(base: string) {
  return `${base}-preview.png`;
}

export function studioDataFileName(base: string) {
  return `${base}-data.json`;
}

/**
 * The pattern's own page and scale settings of the paper, but always with both charts:
 * the studio needs the color and the monochrome one. The one-page file keeps its own choice of the monochrome chart.
 */
export function studioPdfSettings(settings: PdfOutputSettings, paper: PdfPaper): PdfOutputSettings {
  const own = switchPdfPaper(settings, paper);
  return { ...own, colorChart: true, monoChart: paper === "fit" ? own.monoChart : true };
}

function isStudioPageRole(role: string | null): role is StudioPageRole {
  return (STUDIO_PAGE_ROLES as readonly (string | null)[]).includes(role);
}

/** Numbers the pages of a document. Throws if the role of a page is not known: the studio relies on every one. */
export function studioPages(roles: (string | null)[]): StudioPdfFile["pages"] {
  return roles.map((role, index) => {
    if (!isStudioPageRole(role)) throw new Error(`Page ${index + 1} has an unknown role: ${role}`);
    return { n: index + 1, role };
  });
}

const EMPTY_COUNTS: Readonly<StitchCounts> = Object.freeze({
  full: 0,
  petite: 0,
  half: 0,
  quarter: 0,
  back: 0,
  straight: 0,
  frenchKnots: 0,
  beads: 0,
});

function sumCounts(colors: ColorUsage[]): StitchCounts {
  const total = { ...EMPTY_COUNTS };
  for (const { counts } of colors) {
    for (const key of Object.keys(total) as (keyof StitchCounts)[]) total[key] += counts[key];
  }
  return total;
}

const toLength = ({ meters, yards }: ThreadLength): ThreadLength => ({ meters, yards });

export function createStudioData(source: {
  meta: PatternMeta;
  title: string;
  app: string;
  exportedAt: Date;
  fabric: Fabric;
  colors: ColorUsage[];
  /** `colors` are in the order of the legend, too. */
  thread: StudioData["thread"] & { colors: StudioThreadUse[] };
  files: StudioPdfFile[];
  preview: StudioPreview;
}): StudioData {
  const { meta, fabric, colors, thread } = source;
  const { patternId, sku, collection, set, level, levelLabel, materials } = meta;
  return {
    format: STUDIO_DATA_FORMAT,
    patternId,
    exportedAt: source.exportedAt.toISOString(),
    app: source.app,
    hints: { sku, title: source.title, collection, set, level, levelLabel, materials },
    grid: { width: fabric.width, height: fabric.height },
    fabric: { count: fabric.count, kind: fabric.kind, color: fabric.name, rgb: fabric.color.toHex().toUpperCase() },
    stitches: sumCounts(colors),
    thread: { strands: thread.strands, reserve: thread.reserve, counts: thread.counts },
    colors: colors.map(({ brand, number, name, color, counts }, index) => ({
      brand,
      code: number,
      name,
      rgb: `#${color.toUpperCase()}`,
      stitches: counts.full + counts.petite + counts.half + counts.quarter,
      counts,
      thread: { ...toLength(thread.colors[index]!), byCount: thread.colors[index]!.byCount.map(toLength) },
    })),
    files: source.files,
    preview: source.preview,
  };
}

/** Reads the pattern ID from the content of a data file; empty if there is none. */
export function readStudioPatternId(json: string): string {
  try {
    const data = JSON.parse(json) as { patternId?: unknown } | null;
    return typeof data?.patternId === "string" ? data.patternId : "";
  } catch {
    return "";
  }
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", data as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
