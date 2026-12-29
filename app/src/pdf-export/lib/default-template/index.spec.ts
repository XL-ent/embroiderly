import { describe, expect, test } from "vitest";

import { PatternPdf, PdfAsset } from "~/lib/pattern/";

import { BUILTIN_TEMPLATE_HASHES, DEFAULT_PDF_TEMPLATE, pdfTemplateHash, withDefaultPdfTemplate } from "./index.ts";

const asset = (fileName: string, data: unknown) =>
  new PdfAsset({ fileName, content: new TextEncoder().encode(JSON.stringify(data)) });
const createPdf = (template: string, files: PdfAsset[] = []) =>
  new PatternPdf({ template, files, fonts: [], images: [] });

const settings = asset("export-settings.json", { cellSize: 3 });
const ref = (templateOverride: boolean) => asset("pdf-preset.json", { id: "shop", version: 5, templateOverride });

describe("default PDF template", () => {
  test("knows the current version of the template", async () => {
    // Fails after a change of `pattern.typ`: add this hash to `BUILTIN_TEMPLATE_HASHES`,
    // so that patterns saved with this version get the next ones.
    const hash = await pdfTemplateHash(DEFAULT_PDF_TEMPLATE);
    expect(BUILTIN_TEMPLATE_HASHES.has(hash), `The hash of the changed template is ${hash}`).toBe(true);
  });

  test("replaces an empty template, the same one with other line endings, and a copy of a preset", async () => {
    const windows = DEFAULT_PDF_TEMPLATE.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n");
    expect((await withDefaultPdfTemplate(createPdf(windows))).template).toBe(DEFAULT_PDF_TEMPLATE);
    expect((await withDefaultPdfTemplate(createPdf(""))).template).toBe(DEFAULT_PDF_TEMPLATE);

    const preset = await withDefaultPdfTemplate(createPdf("= Old preset", [settings, ref(false)]));
    expect(preset.template).toBe(DEFAULT_PDF_TEMPLATE);
    expect(preset.files).toEqual([settings]);
  });

  test("keeps the pattern's own template", async () => {
    expect((await withDefaultPdfTemplate(createPdf("= Own"))).template).toBe("= Own");
    const changed = await withDefaultPdfTemplate(createPdf("= Changed preset", [settings, ref(true)]));
    expect(changed.template).toBe("= Changed preset");
    expect(changed.files).toEqual([settings]);
  });
});
