import { describe, expect, test } from "vitest";

import { PatternPdf, PdfAsset } from "~/lib/pattern/";

import { withoutPdfPreset } from "./index.ts";

const DEFAULT = "= Default";

function json(fileName: string, data: unknown) {
  return new PdfAsset({ fileName, content: new TextEncoder().encode(JSON.stringify(data)) });
}
function createPdf(template: string, files: PdfAsset[] = []) {
  return new PatternPdf({ template, files, fonts: [], images: [] });
}

describe("withoutPdfPreset", () => {
  const settings = json("export-settings.json", { cellSize: 3 });
  const ref = (templateOverride: boolean) => json("pdf-preset.json", { id: "softgrid", version: 5, templateOverride });

  test("replaces the copy of the preset template and keeps the other files", () => {
    const pdf = withoutPdfPreset(createPdf('#image("logo.png")', [settings, ref(false)]), DEFAULT);
    expect(pdf.template).toBe(DEFAULT);
    expect(pdf.files).toEqual([settings]);
  });

  test("keeps the template changed for the pattern", () => {
    const pdf = withoutPdfPreset(createPdf("= Own", [settings, ref(true)]), DEFAULT);
    expect(pdf.template).toBe("= Own");
    expect(pdf.files).toEqual([settings]);
  });

  test("keeps the template of a pattern without a preset, and fills in a missing one", () => {
    expect(withoutPdfPreset(createPdf("= Own"), DEFAULT).template).toBe("= Own");
    expect(withoutPdfPreset(createPdf(""), DEFAULT).template).toBe(DEFAULT);
  });
});
