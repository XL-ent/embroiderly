import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

import { PdfAsset } from "~/lib/pattern/";

import type { PdfDesignValues } from "../design/";
import { PDF_FLOSS_USAGE_FILE_NAME } from "../floss-usage/";
import { PATTERN_META_FILE_NAME, isPatternImageFile } from "../meta/";
import {
  DEFAULT_PDF_OUTPUT_SETTINGS,
  PDF_OUTPUT_SETTINGS_FILE_NAME,
  PDF_PAPERS,
  expandLegacyPdfMargin,
  isPdfPaperProfileKey,
  normalizePdfOutputSettings,
} from "../settings/";
import type { PdfOutputSettings, PdfOutputSettingsInput, PdfPaper, PdfPaperProfile } from "../settings/";

/** The extension of a preset file. */
export const PDF_PRESET_FILE_EXTENSION = "sgtpl";

/**
 * The value of the preset select option for a pattern that has its own template rather than a preset.
 * It must not be empty: the select (a Reka UI combobox) refuses items with an empty value and breaks the dialog.
 * Preset IDs never take this form (see `createPdfPresetId`).
 */
export const CUSTOM_PDF_PRESET_VALUE = "__custom__";

/** The ID of the built-in preset: the default template of the app with the default settings. */
export const BUILTIN_PDF_PRESET_ID = "embroiderly";

/**
 * The name of the PDF asset through which a pattern refers to a preset.
 * The pattern doesn't copy the preset: the export always uses the latest version from the library.
 */
export const PDF_PRESET_REF_FILE_NAME = "pdf-preset.json";

/** Which patterns a preset suits: by the larger side of the pattern, in stitches. 0 means "no limit". */
export interface PdfPresetRule {
  minSize: number;
  maxSize: number;
}

/** A PDF export preset: the template, its assets and the output settings, kept in the app library. */
export interface PdfPreset {
  /** Stable ID: versions and copies of the same preset on other computers share it. */
  id: string;
  name: string;
  /** Grows with every update of the preset. */
  version: number;
  /** When this version was saved, ISO 8601. */
  updatedAt: string;
  rule: PdfPresetRule;
  template: string;
  settings: PdfOutputSettings;
  files: PdfAsset[];
  fonts: PdfAsset[];
  images: PdfAsset[];
}

/** What a pattern stores about its preset. */
export interface PdfPresetRef {
  id: string;
  /** The preset version used at the last save, to show that the preset has been updated since. */
  version: number;
  /** Output settings changed for this pattern only. They are kept on top of the preset settings. */
  overrides: PdfSettingsOverrides;
  /** Whether the template was changed for this pattern only; then the pattern's own template is used. */
  templateOverride: boolean;
}

/**
 * Files the app generates for every export, or that belong to the pattern rather than to a preset.
 * They never go into a preset.
 */
export const GENERATED_PDF_FILES: readonly string[] = [
  PDF_OUTPUT_SETTINGS_FILE_NAME,
  PDF_FLOSS_USAGE_FILE_NAME,
  PATTERN_META_FILE_NAME,
  PDF_PRESET_REF_FILE_NAME,
  "pattern.oxs",
];

export function isGeneratedPdfFile(fileName: string) {
  return GENERATED_PDF_FILES.includes(fileName) || isPatternImageFile(fileName);
}

export function createBuiltinPdfPreset(template: string): PdfPreset {
  return {
    id: BUILTIN_PDF_PRESET_ID,
    name: "Embroiderly",
    version: 1,
    updatedAt: "",
    rule: { minSize: 0, maxSize: 0 },
    template,
    settings: structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS),
    files: [],
    fonts: [],
    images: [],
  };
}

/** Makes an ID from a preset name: lowercase latin letters, digits and dashes, plus a random suffix. */
export function createPdfPresetId(name: string) {
  const slug = name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 8);
  return slug ? `${slug}-${suffix}` : `preset-${suffix}`;
}

/** Pattern size categories a preset can be meant for, by the larger side of the pattern in stitches. */
export const PDF_PRESET_SIZE_CATEGORIES = {
  any: { minSize: 0, maxSize: 0 },
  small: { minSize: 0, maxSize: 100 },
  medium: { minSize: 101, maxSize: 200 },
  large: { minSize: 201, maxSize: 0 },
} as const satisfies Record<string, PdfPresetRule>;
export type PdfPresetSizeCategory = keyof typeof PDF_PRESET_SIZE_CATEGORIES;

/** The category of a size rule; `custom` for a rule with other bounds (e.g. typed in by an older version). */
export function pdfPresetSizeCategory(rule: PdfPresetRule): PdfPresetSizeCategory | "custom" {
  const entry = Object.entries(PDF_PRESET_SIZE_CATEGORIES).find(
    ([, bounds]) => bounds.minSize === rule.minSize && bounds.maxSize === rule.maxSize,
  );
  return entry ? (entry[0] as PdfPresetSizeCategory) : "custom";
}

/**
 * The preset that suits a pattern of the given size best: one with a size rule that matches.
 * Among several, the first by name. `undefined` when no preset has a matching size rule.
 */
export function pickPdfPresetBySize<T extends Pick<PdfPreset, "name" | "rule">>(
  presets: T[],
  width: number,
  height: number,
): T | undefined {
  return sortPdfPresets(presets, width, height).find(
    (preset) => (preset.rule.minSize > 0 || preset.rule.maxSize > 0) && pdfPresetMatches(preset.rule, width, height),
  );
}

/** Whether the preset suits a pattern of the given size, in stitches. */
export function pdfPresetMatches(rule: PdfPresetRule, width: number, height: number) {
  const size = Math.max(width, height);
  if (rule.minSize > 0 && size < rule.minSize) return false;
  if (rule.maxSize > 0 && size > rule.maxSize) return false;
  return true;
}

/**
 * Orders presets for a pattern: the ones whose rule suits the pattern size go first,
 * presets with a size rule before the ones without it, then by name.
 */
export function sortPdfPresets<T extends Pick<PdfPreset, "name" | "rule">>(
  presets: T[],
  width: number,
  height: number,
): T[] {
  const score = (preset: T) => {
    const hasRule = preset.rule.minSize > 0 || preset.rule.maxSize > 0;
    if (!pdfPresetMatches(preset.rule, width, height)) return 2;
    return hasRule ? 0 : 1;
  };
  return [...presets].sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name));
}

/**
 * The pattern's own changes of the preset settings.
 * Page and scale values are kept per paper in `profiles`, so that a change for Letter doesn't touch A4.
 */
export type PdfSettingsOverrides = PdfOutputSettingsInput;

/**
 * The settings of a pattern: the preset settings with the pattern's own changes on top.
 * The top-level page and scale values come from the profile of the resulting paper.
 */
export function applyPdfOverrides(settings: PdfOutputSettings, overrides: PdfSettingsOverrides): PdfOutputSettings {
  const base = normalizePdfOutputSettings(settings);
  const { profiles: ownProfiles = {}, ...rawFlat } = overrides;
  const flat = expandLegacyPdfMargin(rawFlat);
  const paper = (flat.paper ?? base.paper) as PdfPaper;

  // Overrides of older versions kept page and scale values at the top level: they belong to their paper.
  const legacy: Partial<PdfPaperProfile> = {};
  const rest: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flat)) {
    if (isPdfPaperProfileKey(key)) (legacy as Record<string, unknown>)[key] = value;
    else rest[key] = value;
  }

  const profiles = Object.fromEntries(
    PDF_PAPERS.map((p) => [
      p,
      {
        ...base.profiles[p],
        ...expandLegacyPdfMargin(ownProfiles[p] ?? {}),
        ...(p === paper ? legacy : {}),
      } satisfies PdfPaperProfile,
    ]),
  ) as Record<PdfPaper, PdfPaperProfile>;
  // Design values are overridden one by one, so that the pattern keeps getting the preset's other values.
  const design = { ...base.design, ...(rest.design as PdfDesignValues | undefined) };
  return normalizePdfOutputSettings({ ...base, ...rest, design, ...profiles[paper], paper, profiles });
}

/** The settings that differ from the preset, i.e. what the pattern has to keep on its own. */
export function diffPdfSettings(base: PdfOutputSettings, settings: PdfOutputSettings): PdfSettingsOverrides {
  const from = normalizePdfOutputSettings(base);
  const to = normalizePdfOutputSettings(settings);
  const overrides: Record<string, unknown> = {};
  for (const key of Object.keys(to) as (keyof PdfOutputSettings)[]) {
    if (key === "profiles" || key === "design" || isPdfPaperProfileKey(key)) continue;
    if (to[key] !== from[key]) overrides[key] = to[key];
  }
  const design = Object.entries(to.design).filter(([key, value]) => from.design[key] !== value);
  if (design.length) overrides.design = Object.fromEntries(design);

  const profiles: Partial<Record<PdfPaper, Partial<PdfPaperProfile>>> = {};
  for (const paper of PDF_PAPERS) {
    const changed = Object.entries(to.profiles[paper]).filter(
      ([key, value]) => from.profiles[paper][key as keyof PdfPaperProfile] !== value,
    );
    if (changed.length) profiles[paper] = Object.fromEntries(changed) as Partial<PdfPaperProfile>;
  }
  if (Object.keys(profiles).length) overrides.profiles = profiles;
  return overrides as PdfSettingsOverrides;
}

/**
 * How many settings the pattern changed, counting every page and scale value of every paper.
 * The chosen paper itself isn't a change: switching it only shows the profile of another paper.
 */
export function countPdfOverrides(overrides: PdfSettingsOverrides) {
  const { profiles = {}, paper: _paper, design = {}, ...flat } = overrides;
  return (
    Object.keys(flat).length +
    Object.keys(design).length +
    Object.values(profiles).reduce((sum, profile) => sum + Object.keys(profile).length, 0)
  );
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Reads the preset reference of a pattern, if any. */
export function readPdfPresetRef(files: PdfAsset[]): PdfPresetRef | undefined {
  const file = files.find((asset) => asset.fileName === PDF_PRESET_REF_FILE_NAME);
  if (!file) return undefined;
  try {
    const data = JSON.parse(decoder.decode(file.content)) as Partial<PdfPresetRef>;
    if (typeof data.id !== "string" || !data.id) return undefined;
    return {
      id: data.id,
      version: typeof data.version === "number" ? data.version : 0,
      overrides: typeof data.overrides === "object" && data.overrides !== null ? data.overrides : {},
      templateOverride: data.templateOverride === true,
    };
  } catch {
    return undefined;
  }
}

export function createPdfPresetRefAsset(ref: PdfPresetRef): PdfAsset {
  return new PdfAsset({ fileName: PDF_PRESET_REF_FILE_NAME, content: encoder.encode(JSON.stringify(ref, null, 2)) });
}

/** Returns a copy of the assets with the file of the given name replaced, added or (with no `asset`) removed. */
export function replacePdfFile(files: PdfAsset[], fileName: string, asset?: PdfAsset): PdfAsset[] {
  const rest = files.filter((file) => file.fileName !== fileName);
  return asset ? [...rest, asset] : rest;
}

/** Merges assets by file name; the later lists win. */
export function mergePdfAssets(...lists: PdfAsset[][]): PdfAsset[] {
  const byName = new Map<string, PdfAsset>();
  for (const list of lists) for (const asset of list) byName.set(asset.fileName, asset);
  return [...byName.values()];
}

/** The manifest of a preset file. The template and the assets are stored next to it. */
interface PdfPresetManifest {
  format: 1;
  id: string;
  name: string;
  version: number;
  updatedAt: string;
  rule: PdfPresetRule;
  settings: PdfOutputSettings;
}

/**
 * Packs a preset into a `.sgtpl` file: a ZIP archive with `preset.json`, `template.typ`
 * and the assets in the `files/`, `fonts/` and `images/` folders.
 */
export function packPdfPreset(preset: PdfPreset): Uint8Array {
  const manifest: PdfPresetManifest = {
    format: 1,
    id: preset.id,
    name: preset.name,
    version: preset.version,
    updatedAt: preset.updatedAt,
    rule: preset.rule,
    settings: preset.settings,
  };
  const entries: Record<string, Uint8Array> = {
    "preset.json": strToU8(JSON.stringify(manifest, null, 2)),
    "template.typ": strToU8(preset.template),
  };
  for (const [folder, assets] of [
    ["files", preset.files],
    ["fonts", preset.fonts],
    ["images", preset.images],
  ] as const) {
    for (const asset of assets) entries[`${folder}/${asset.fileName}`] = asset.content;
  }
  return zipSync(entries, { level: 6 });
}

export class InvalidPdfPresetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidPdfPresetError";
  }
}

/** Unpacks a `.sgtpl` file. Throws `InvalidPdfPresetError` when it is not a preset. */
export function unpackPdfPreset(data: Uint8Array): PdfPreset {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(data);
  } catch {
    throw new InvalidPdfPresetError("Not a ZIP archive");
  }

  const manifestData = entries["preset.json"];
  const template = entries["template.typ"];
  if (!manifestData || !template) throw new InvalidPdfPresetError("No preset.json or template.typ");

  let manifest: Partial<PdfPresetManifest>;
  try {
    manifest = JSON.parse(strFromU8(manifestData)) as Partial<PdfPresetManifest>;
  } catch {
    throw new InvalidPdfPresetError("Invalid preset.json");
  }
  if (typeof manifest.id !== "string" || !manifest.id) throw new InvalidPdfPresetError("No preset ID");

  const assets = (folder: string) =>
    Object.entries(entries)
      .filter(([path]) => path.startsWith(`${folder}/`) && path.length > folder.length + 1)
      .map(([path, content]) => new PdfAsset({ fileName: path.slice(folder.length + 1), content }));

  return {
    id: manifest.id,
    name: typeof manifest.name === "string" && manifest.name ? manifest.name : manifest.id,
    version: typeof manifest.version === "number" && manifest.version > 0 ? manifest.version : 1,
    updatedAt: typeof manifest.updatedAt === "string" ? manifest.updatedAt : "",
    rule: {
      minSize: Number(manifest.rule?.minSize) || 0,
      maxSize: Number(manifest.rule?.maxSize) || 0,
    },
    template: strFromU8(template),
    settings: normalizePdfOutputSettings(manifest.settings ?? {}),
    files: assets("files").filter((asset) => !isGeneratedPdfFile(asset.fileName)),
    fonts: assets("fonts"),
    images: assets("images"),
  };
}
