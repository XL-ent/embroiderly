import { PatternPdf } from "~/lib/pattern/";
import type { PdfAsset } from "~/lib/pattern/";

/**
 * Older versions had a library of presets (a template with its assets and settings), and a pattern referred to one
 * with this file. The pattern also got a copy of the preset template and its settings, but not of the assets.
 */
const PDF_PRESET_REF_FILE_NAME = "pdf-preset.json";

function hasOwnTemplate(ref: PdfAsset) {
  try {
    const data = JSON.parse(new TextDecoder().decode(ref.content)) as { templateOverride?: unknown } | null;
    return data?.templateOverride === true;
  } catch {
    return false;
  }
}

/**
 * Detaches the PDF of a pattern from the preset it was made with. The settings stay as they are.
 * The copy of the preset template is replaced with the default one: it doesn't work without the preset assets.
 * A template that the user has changed for this pattern is kept.
 */
export function withoutPdfPreset(pdf: PatternPdf, defaultTemplate: string): PatternPdf {
  const ref = pdf.files.find((file) => file.fileName === PDF_PRESET_REF_FILE_NAME);
  const keepTemplate = pdf.template.trim() !== "" && (!ref || hasOwnTemplate(ref));
  return new PatternPdf({
    template: keepTemplate ? pdf.template : defaultTemplate,
    files: pdf.files.filter((file) => file !== ref),
    fonts: pdf.fonts,
    images: pdf.images,
  });
}
