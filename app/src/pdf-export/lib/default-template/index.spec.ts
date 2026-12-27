import { strToU8, zipSync } from "fflate";
import { describe, expect, test } from "vitest";

import { PatternPdf, PdfAsset } from "~/lib/pattern/";

import {
  BUILTIN_PDF_TEMPLATE,
  defaultPdfTemplateAssets,
  pdfTemplateHash,
  unpackPdfTemplate,
  withDefaultPdfTemplate,
  withoutDefaultPdfTemplate,
} from "./index.ts";

const asset = (fileName: string, data: unknown = fileName) =>
  new PdfAsset({ fileName, content: new TextEncoder().encode(JSON.stringify(data)) });
const createPdf = (template: string, files: PdfAsset[] = []) =>
  new PatternPdf({ template, files, fonts: [], images: [] });

const shop = { template: '#image("logo.png")', files: [asset("logo.png")], fonts: [asset("Serif.ttf")], images: [] };
const settings = asset("export-settings.json", { cellSize: 3 });
const ref = (templateOverride: boolean) => asset("pdf-preset.json", { id: "shop", version: 5, templateOverride });

describe("default PDF template", () => {
  test("replaces every version of the template of the app, an empty one, and a copy of a preset", async () => {
    // Fails after a change of `pattern.typ`: add this hash to `BUILTIN_TEMPLATE_HASHES`.
    const hash = await pdfTemplateHash(BUILTIN_PDF_TEMPLATE.template);
    const builtin = await withDefaultPdfTemplate(createPdf(BUILTIN_PDF_TEMPLATE.template), shop);
    expect(builtin.template, `The hash of the changed template is ${hash}`).toBe(shop.template);

    const windows = BUILTIN_PDF_TEMPLATE.template.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n");
    expect((await withDefaultPdfTemplate(createPdf(windows), shop)).template).toBe(shop.template);
    expect((await withDefaultPdfTemplate(createPdf(""), shop)).template).toBe(shop.template);

    const preset = await withDefaultPdfTemplate(createPdf("= Old preset", [settings, ref(false)]), shop);
    expect(preset.template).toBe(shop.template);
    expect(preset.files).toEqual([settings]);
  });

  test("keeps the pattern's own template", async () => {
    expect((await withDefaultPdfTemplate(createPdf("= Own"), shop)).template).toBe("= Own");
    const changed = await withDefaultPdfTemplate(createPdf("= Changed preset", [settings, ref(true)]), shop);
    expect(changed.template).toBe("= Changed preset");
    expect(changed.files).toEqual([settings]);
  });

  test("is not copied to the pattern", () => {
    const saved = withoutDefaultPdfTemplate(createPdf(shop.template, [settings]), shop);
    expect(saved.template).toBe(BUILTIN_PDF_TEMPLATE.template);
    expect(saved.files).toEqual([settings]);
    expect(withoutDefaultPdfTemplate(createPdf("= Own"), shop).template).toBe("= Own");
  });

  test("gives way to the pattern's own assets", () => {
    expect(defaultPdfTemplateAssets(shop, createPdf(""))).toEqual({ files: shop.files, fonts: shop.fonts });
    expect(defaultPdfTemplateAssets(shop, createPdf("", [asset("logo.png", "own")])).files).toEqual([]);
  });

  test("is read from a .sgtpl file", () => {
    const text = strToU8("= Shop");
    const data = zipSync({
      "preset.json": text,
      "template.typ": text,
      "files/logo.png": text,
      "fonts/Serif.ttf": text,
    });
    const template = unpackPdfTemplate(data);
    expect(template.template).toBe("= Shop");
    expect(template.files.map((file) => file.fileName)).toEqual(["logo.png"]);
    expect(template.fonts.map((file) => file.fileName)).toEqual(["Serif.ttf"]);
    expect(template.images).toEqual([]);
    expect(() => unpackPdfTemplate(zipSync({ "a.txt": text }))).toThrow("template.typ");
  });
});
