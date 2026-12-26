import { PdfAsset, ownPatternTitle, stripPatternExtension } from "~/lib/pattern/";

import { pdfFileBaseName } from "../file-names/";

/**
 * The name of the file through which the publishing metadata of a pattern is passed to the Typst template.
 * The template reads it with `json("pattern-meta.json")`.
 *
 * The metadata is edited in the "Pattern Information" dialog and stored as a PDF asset inside the pattern file,
 * so that the pattern data model (and the saved session snapshots) stay unchanged.
 */
export const PATTERN_META_FILE_NAME = "pattern-meta.json";

/**
 * Images of a pattern, picked in the "Pattern Information" dialog: the QR code, the cover (a whole first page),
 * a picture of the set (to promote it) and a banner of the collection.
 * Each is stored as `pattern-<kind>.<extension>` next to the metadata. They belong to the pattern, never to a preset.
 */
export const PATTERN_IMAGE_KINDS = ["qr", "cover", "setImage", "banner"] as const;
export type PatternImageKind = (typeof PATTERN_IMAGE_KINDS)[number];

const PATTERN_IMAGE_FILE_PREFIXES: Readonly<Record<PatternImageKind, string>> = Object.freeze({
  qr: "pattern-qr.",
  cover: "pattern-cover.",
  setImage: "pattern-set.",
  banner: "pattern-banner.",
});

export function isPatternImageFile(fileName: string, kind?: PatternImageKind) {
  const kinds = kind ? [kind] : PATTERN_IMAGE_KINDS;
  return kinds.some((k) => fileName.startsWith(PATTERN_IMAGE_FILE_PREFIXES[k]));
}

/** The highest difficulty level. */
export const PATTERN_MAX_LEVEL = 5;

/** Publishing metadata of a pattern: what the final PDF needs besides the pattern itself. */
export interface PatternMeta {
  /**
   * The permanent ID of the pattern: a UUID given on the first export for SoftGrid Studio, or empty before it.
   * The studio recognizes the pattern by it, whatever the file is called. A copy of the file keeps the ID.
   */
  patternId: string;
  /** Product code (SKU), e.g. `SG-01SP001-D`. */
  sku: string;
  /** Collection the pattern belongs to, e.g. `Quiet Landscapes`. */
  collection: string;
  /** Set (series) of related patterns within the collection, e.g. `Open Sky`. */
  set: string;
  /** Difficulty level from 1 to `PATTERN_MAX_LEVEL`, or 0 when not set. */
  level: number;
  /** Difficulty name shown next to the level, e.g. `Beginner`. */
  levelLabel: string;
  /** Recommended materials (fabric, threads, tools). */
  materials: string;
  /**
   * Stitching notes for the stitcher.
   * Not edited in the "Pattern Information" dialog anymore: the notes page will get its own feature.
   * The value is kept so that nothing typed earlier is lost.
   */
  notes: string;
  /** Contacts (shop, e-mail, social networks), one per line. */
  contacts: string;
  /** The file name of the QR code image (`pattern-qr.png`, ...), or empty when there is none. */
  qr: string;
  /** The file name of the cover image (`pattern-cover.jpg`, ...): the whole first page of the document. */
  cover: string;
  /** The file name of the picture of the set (`pattern-set.jpg`, ...), to promote the other patterns of the set. */
  setImage: string;
  /** The file name of the collection banner (`pattern-banner.jpg`, ...). */
  banner: string;
}

export const DEFAULT_PATTERN_META: Readonly<PatternMeta> = Object.freeze({
  patternId: "",
  sku: "",
  collection: "",
  set: "",
  level: 0,
  levelLabel: "",
  materials: "",
  notes: "",
  contacts: "",
  qr: "",
  cover: "",
  setImage: "",
  banner: "",
});

const decoder = new TextDecoder();
const encoder = new TextEncoder();

/** Normalizes the metadata: known keys only, with the expected types. */
function normalize(data: Record<string, unknown>): PatternMeta {
  const text = (key: keyof PatternMeta) => (typeof data[key] === "string" ? (data[key] as string) : "");
  const level = Number(data.level);
  return {
    patternId: text("patternId"),
    sku: text("sku"),
    collection: text("collection"),
    set: text("set"),
    level: Number.isInteger(level) && level >= 0 && level <= PATTERN_MAX_LEVEL ? level : 0,
    levelLabel: text("levelLabel"),
    materials: text("materials"),
    notes: text("notes"),
    contacts: text("contacts"),
    qr: isPatternImageFile(text("qr"), "qr") ? text("qr") : "",
    cover: isPatternImageFile(text("cover"), "cover") ? text("cover") : "",
    setImage: isPatternImageFile(text("setImage"), "setImage") ? text("setImage") : "",
    banner: isPatternImageFile(text("banner"), "banner") ? text("banner") : "",
  };
}

/** Reads the metadata from the PDF assets, falling back to empty values for anything missing or invalid. */
export function readPatternMeta(files: PdfAsset[]): PatternMeta {
  const file = files.find((asset) => asset.fileName === PATTERN_META_FILE_NAME);
  if (!file) return { ...DEFAULT_PATTERN_META };

  try {
    const parsed: unknown = JSON.parse(decoder.decode(file.content));
    if (typeof parsed !== "object" || parsed === null) return { ...DEFAULT_PATTERN_META };
    return normalize(parsed as Record<string, unknown>);
  } catch {
    return { ...DEFAULT_PATTERN_META };
  }
}

/** Creates the PDF asset that carries the metadata into the Typst world. */
export function createPatternMetaAsset(meta: PatternMeta): PdfAsset {
  return new PdfAsset({
    fileName: PATTERN_META_FILE_NAME,
    content: encoder.encode(JSON.stringify(normalize({ ...meta }), null, 2)),
  });
}

/** An image of a pattern, as it is changed in the "Pattern Information" dialog. */
export type PatternImageChange = { action: "keep" } | { action: "remove" } | { action: "set"; asset: PdfAsset };
export type PatternImageChanges = Partial<Record<PatternImageKind, PatternImageChange>>;

/** Returns a copy of the PDF assets with the images replaced or removed; kinds that aren't mentioned are kept. */
export function withPatternImages(files: PdfAsset[], changes: PatternImageChanges): PdfAsset[] {
  let result = files;
  for (const kind of PATTERN_IMAGE_KINDS) {
    const change = changes[kind];
    if (!change || change.action === "keep") continue;
    result = result.filter((file) => !isPatternImageFile(file.fileName, kind));
    if (change.action === "set") result = [...result, change.asset];
  }
  return result;
}

/** Creates an image asset of the given kind from an image file name and content. */
export function createPatternImageAsset(kind: PatternImageKind, sourceName: string, content: Uint8Array): PdfAsset {
  const extension = /\.([a-z0-9]+)$/iu.exec(sourceName)?.[1]?.toLowerCase() ?? "png";
  return new PdfAsset({ fileName: `${PATTERN_IMAGE_FILE_PREFIXES[kind]}${extension}`, content });
}

/** Returns a copy of the PDF assets with the metadata asset added or replaced. */
export function withPatternMeta(files: PdfAsset[], meta: PatternMeta): PdfAsset[] {
  const asset = createPatternMetaAsset(meta);
  const index = files.findIndex((file) => file.fileName === PATTERN_META_FILE_NAME);
  if (index === -1) return [...files, asset];
  return files.map((file, i) => (i === index ? asset : file));
}

/**
 * A product code looks like `SG-01SP001-D`, `SG04-CR_WC-D`, `SG05_B3_D` or `SG10-S06-D`:
 * a letter prefix with a number, followed by one or more parts separated by `-` or `_`.
 */
const SKU_PATTERN = /^[A-Za-z]{1,6}-?\d+[A-Za-z0-9]*(?:[-_][A-Za-z0-9]+)+$/u;

/**
 * Suggests a product code from names the pattern is known by (its file name, its title).
 * The code is taken from the beginning of a name, e.g. `SG04-CR_WC-D Piggies.xsd` gives `SG04-CR_WC-D`.
 */
export function suggestSku(...names: (string | undefined)[]): string {
  for (const name of names) {
    if (!name) continue;
    const stem = name.trim().replace(/\.[A-Za-z0-9]+$/u, "");
    const first = stem.split(/\s+/u)[0] ?? "";
    if (SKU_PATTERN.test(first)) return first;
  }
  return "";
}

/** Suggests a collection code from the product code: its letter prefix with the number, e.g. `SG-01` or `SG04`. */
export function suggestCollection(sku: string): string {
  return /^([A-Za-z]{1,6}-?\d+)/u.exec(sku.trim())?.[1] ?? "";
}

/**
 * Fills in the empty SKU and collection from the names the pattern is known by.
 * Returns the metadata and which fields were filled in, so that the user can check them.
 */
export function suggestPatternMeta(
  meta: PatternMeta,
  ...names: (string | undefined)[]
): { meta: PatternMeta; suggested: (keyof PatternMeta)[] } {
  const result = { ...meta };
  const suggested: (keyof PatternMeta)[] = [];

  if (!result.sku) {
    result.sku = suggestSku(...names);
    if (result.sku) suggested.push("sku");
  }
  if (!result.collection) {
    result.collection = suggestCollection(result.sku);
    if (result.collection) suggested.push("collection");
  }

  return { meta: result, suggested };
}

/**
 * The SKU, the title and the base of the file names for an export.
 * Without a saved SKU, the one suggested from the names; without a title, the tab (file) name.
 */
export function patternExportNames(files: PdfAsset[], tabTitle: string, infoTitle: string) {
  const title = ownPatternTitle(infoTitle) || stripPatternExtension(tabTitle);
  const { sku } = suggestPatternMeta(readPatternMeta(files), tabTitle, infoTitle).meta;
  return { sku, title, base: pdfFileBaseName(sku, title) };
}
