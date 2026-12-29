import builtinTemplate from "@embroiderly/pdf-export/template.typ?raw";

import { PatternPdf } from "~/lib/pattern/";
import type { PdfAsset } from "~/lib/pattern/";

/** The template for patterns that have none of their own. */
export const DEFAULT_PDF_TEMPLATE: string = builtinTemplate;

/**
 * Every version the template of the app has had: the beginnings of the SHA-256 hashes, with LF line endings.
 * A new pattern gets a copy of it, so the copy in a pattern file may be of any version, and means "no own template".
 * After changing `pattern.typ`, add its hash here (the test tells it).
 */
export const BUILTIN_TEMPLATE_HASHES: ReadonlySet<string> = new Set([
  "57a114cbe6fc237f", // 2025-06-14
  "fc3a0439a04043bc", // 2025-06-15
  "aee47b53a12926f8", // 2025-06-28
  "54f5dca9e36331d2", // 2025-10-24
  "fa398945ce4a1d33", // 2026-05-09
  "8d7bbf14fb233384", // 2026-06-04
  "4a80f6e2fd17df69", // 2026-07-25
  "187fa520afd2615d", // 2026-10-17
  "9c5dfff41f99ed60", // 2026-10-17
  "eec1f1ee0e63312e", // 2026-10-30
  "f25050e8fc674df3", // 2026-10-30
  "20ab030678c5eecc", // 2026-12-14
  "63d38c7f9ef7fa71", // 2026-12-14
  "f468c428c4fd8380", // 2026-12-14
  "fea3128d2e31eb87", // 2026-12-14
  "8fd85212659c2d20", // 2026-12-15
  "b74b5a572d8dc261", // 2026-12-15
  "c3315313de74805a", // 2026-12-15
  "f28360fc13d01f31", // 2026-12-15
  "5ae909c1690d1fb8", // 2026-12-16
  "703144e7e4786c34", // 2026-12-16
  "731699c78c7ea17f", // 2026-12-16
  "76b2813e70fb5539", // 2026-12-16
  "b8acc67edd32e686", // 2026-12-16
  "c6ad4e2da2cfc336", // 2026-12-16
  "dcef54931627085d", // 2026-12-16
  "0ab2974c867a2aa8", // 2026-12-17
  "3462905f9b4e2bfc", // 2026-12-17
  "66d884dbc0564c29", // 2026-12-17
  "bcc1b31915448d86", // 2026-12-17
  "09341e89d3dae5ad", // 2026-12-22
  "e0ebedb10106c2da", // 2026-12-25
  "2f5e5236d9686ec3", // 2026-12-26
]);

export async function pdfTemplateHash(template: string) {
  const data = new TextEncoder().encode(template.replaceAll("\r\n", "\n"));
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash).slice(0, 8), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Older versions had a library of presets (a template with its assets and settings), and a pattern referred to one
 * with this file. The pattern also got a copy of the preset template and its settings, but not of the assets.
 */
const PDF_PRESET_REF_FILE_NAME = "pdf-preset.json";

function isTemplateChangedAfterPreset(ref: PdfAsset) {
  try {
    const data = JSON.parse(new TextDecoder().decode(ref.content)) as { templateOverride?: unknown } | null;
    return data?.templateOverride === true;
  } catch {
    return false;
  }
}

/**
 * Prepares the PDF of a pattern for the export: puts in the default template, unless the pattern has its own one,
 * and removes the reference to a preset. The settings stay as they are.
 */
export async function withDefaultPdfTemplate(pdf: PatternPdf): Promise<PatternPdf> {
  const ref = pdf.files.find((file) => file.fileName === PDF_PRESET_REF_FILE_NAME);
  const isOwn =
    pdf.template.trim() !== "" &&
    (!ref || isTemplateChangedAfterPreset(ref)) &&
    !BUILTIN_TEMPLATE_HASHES.has(await pdfTemplateHash(pdf.template));
  return new PatternPdf({
    template: isOwn ? pdf.template : DEFAULT_PDF_TEMPLATE,
    files: pdf.files.filter((file) => file !== ref),
    fonts: pdf.fonts,
    images: pdf.images,
  });
}
