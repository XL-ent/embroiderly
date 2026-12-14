import { describe, expect, test } from "vitest";

import { PdfAsset } from "~/lib/pattern/";

import {
  DEFAULT_PDF_OUTPUT_SETTINGS,
  PDF_OUTPUT_SETTINGS_FILE_NAME,
  createPdfOutputSettingsAsset,
  readPdfOutputSettings,
  templateUsesOutputSettings,
} from "./index.ts";

describe("PDF output settings", () => {
  test("falls back to defaults when the settings file is missing", () => {
    expect(readPdfOutputSettings([])).toEqual(DEFAULT_PDF_OUTPUT_SETTINGS);
  });

  test("round-trips through a PDF asset", () => {
    const settings = { ...DEFAULT_PDF_OUTPUT_SETTINGS, paper: "us-letter" as const, scale: 80, colorChart: false };
    const asset = createPdfOutputSettingsAsset(settings);

    expect(asset.fileName).toBe(PDF_OUTPUT_SETTINGS_FILE_NAME);
    expect(readPdfOutputSettings([asset])).toEqual(settings);
  });

  test("fills missing keys with defaults and ignores invalid JSON", () => {
    const partial = new PdfAsset({
      fileName: PDF_OUTPUT_SETTINGS_FILE_NAME,
      content: new TextEncoder().encode('{"paper":"fit"}'),
    });
    expect(readPdfOutputSettings([partial])).toEqual({ ...DEFAULT_PDF_OUTPUT_SETTINGS, paper: "fit" });

    const invalid = new PdfAsset({ fileName: PDF_OUTPUT_SETTINGS_FILE_NAME, content: new TextEncoder().encode("{") });
    expect(readPdfOutputSettings([invalid])).toEqual(DEFAULT_PDF_OUTPUT_SETTINGS);
  });

  test("detects whether the template reads the settings", () => {
    expect(templateUsesOutputSettings('#let settings = json("export-settings.json")')).toBe(true);
    expect(templateUsesOutputSettings('#set page(paper: "a4")')).toBe(false);
  });
});
