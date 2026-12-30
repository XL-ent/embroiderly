import { describe, expect, test } from "vitest";

import { PdfAsset } from "~/lib/pattern/";

import {
  DEFAULT_PDF_OUTPUT_SETTINGS,
  normalizePdfOutputSettings,
  PDF_OUTPUT_SETTINGS_FILE_NAME,
  createPdfOutputSettingsAsset,
  readPdfOutputSettings,
  switchPdfPaper,
  templateUsesOutputSettings,
} from "./index.ts";
import type { PdfOutputSettingsInput } from "./index.ts";

describe("PDF output settings", () => {
  test("falls back to defaults when the settings file is missing", () => {
    expect(readPdfOutputSettings([])).toEqual(DEFAULT_PDF_OUTPUT_SETTINGS);
  });

  test("round-trips through a PDF asset", () => {
    const settings = normalizePdfOutputSettings({
      ...DEFAULT_PDF_OUTPUT_SETTINGS,
      paper: "us-letter",
      scale: 80,
      colorChart: false,
    });
    const asset = createPdfOutputSettingsAsset(settings);

    expect(asset.fileName).toBe(PDF_OUTPUT_SETTINGS_FILE_NAME);
    expect(readPdfOutputSettings([asset])).toEqual(settings);
  });

  test("the defaults leave room for the header and footer of the studio on every paper", () => {
    const { profiles } = DEFAULT_PDF_OUTPUT_SETTINGS;
    const margins = { marginTop: 15, marginRight: 15, marginBottom: 15, marginLeft: 15 };
    expect(profiles.a4).toMatchObject({ ...margins, scaleMode: "mm", cellSize: 2.25, monoChart: true });
    expect(profiles["us-letter"]).toMatchObject({ ...margins, scaleMode: "mm", cellSize: 2.3, monoChart: true });
    expect(profiles.fit).toMatchObject({ ...margins, scaleMode: "mm", cellSize: 2.3, monoChart: false });
    // Normalizing complete settings changes nothing.
    expect(normalizePdfOutputSettings(DEFAULT_PDF_OUTPUT_SETTINGS)).toEqual(DEFAULT_PDF_OUTPUT_SETTINGS);
  });

  test("fills gaps in saved settings with the values of older versions and ignores invalid JSON", () => {
    const partial = new PdfAsset({
      fileName: PDF_OUTPUT_SETTINGS_FILE_NAME,
      content: new TextEncoder().encode('{"paper":"fit","overlap":5}'),
    });
    expect(readPdfOutputSettings([partial])).toMatchObject({
      paper: "fit",
      marginTop: 25,
      scaleMode: "percent",
      scale: 150,
      labelSize: 8,
      majorLineColor: "646464",
      centerLineColor: "000000",
      monoChart: false,
    });

    const invalid = new PdfAsset({ fileName: PDF_OUTPUT_SETTINGS_FILE_NAME, content: new TextEncoder().encode("{") });
    expect(readPdfOutputSettings([invalid])).toEqual(DEFAULT_PDF_OUTPUT_SETTINGS);
  });

  test("gives the current defaults instead of the untouched defaults of older versions", () => {
    const read = (input: PdfOutputSettingsInput) =>
      readPdfOutputSettings([createPdfOutputSettingsAsset(normalizePdfOutputSettings(input))]);
    expect(read({ paper: "us-letter" })).toEqual(DEFAULT_PDF_OUTPUT_SETTINGS);
    expect(read({})).toEqual(switchPdfPaper(DEFAULT_PDF_OUTPUT_SETTINGS, "a4"));
    // Anything changed means that the settings were chosen for the pattern.
    expect(read({ marginTop: 20 })).toMatchObject({ marginTop: 20, marginLeft: 25, scale: 150, labelSize: 8 });
  });

  describe("the former default margins of 12 mm", () => {
    const margins = { marginTop: 12, marginRight: 12, marginBottom: 12, marginLeft: 12 };
    const { profiles } = DEFAULT_PDF_OUTPUT_SETTINGS;
    const former = normalizePdfOutputSettings({
      ...DEFAULT_PDF_OUTPUT_SETTINGS,
      ...margins,
      profiles: { a4: { ...profiles.a4, ...margins }, fit: { ...profiles.fit, ...margins } },
    });
    const readFormer = (settings: PdfOutputSettingsInput) =>
      readPdfOutputSettings([
        new PdfAsset({
          fileName: PDF_OUTPUT_SETTINGS_FILE_NAME,
          content: new TextEncoder().encode(JSON.stringify(settings)),
        }),
      ]);

    test("give way to the current ones if nothing was changed", () => {
      expect(readFormer(former)).toEqual(DEFAULT_PDF_OUTPUT_SETTINGS);
      expect(readFormer({ ...switchPdfPaper(former, "a4"), design: { a: 1 } })).toEqual({
        ...switchPdfPaper(DEFAULT_PDF_OUTPUT_SETTINGS, "a4"),
        design: { a: 1 },
      });
    });

    test("stay together with any other choice", () => {
      expect(readFormer({ ...former, cellSize: 2.5 })).toMatchObject({ ...margins, cellSize: 2.5 });
      expect(readFormer({ ...former, marginLeft: 20 })).toMatchObject({ ...margins, marginLeft: 20 });
    });

    test("stay when they are chosen now", () => {
      expect(readPdfOutputSettings([createPdfOutputSettingsAsset(former)])).toEqual(former);
    });
  });

  test("drops settings of older versions", () => {
    const legacy = new PdfAsset({
      fileName: PDF_OUTPUT_SETTINGS_FILE_NAME,
      content: new TextEncoder().encode('{"fitToPage":true,"scale":140}'),
    });
    const settings = readPdfOutputSettings([legacy]);
    expect(settings).toEqual(normalizePdfOutputSettings({ scale: 140 }));
    // Without stored profiles, every paper starts with the same page and scale values.
    expect(settings.profiles["us-letter"].scale).toBe(140);
  });

  test("detects whether the template reads the settings", () => {
    expect(templateUsesOutputSettings('#let settings = json("export-settings.json")')).toBe(true);
    expect(templateUsesOutputSettings('#set page(paper: "a4")')).toBe(false);
  });
});

describe("normalizePdfOutputSettings", () => {
  test("reads the legacy fit scale mode as percent", () => {
    const settings = normalizePdfOutputSettings({ scaleMode: "fit" as never, scale: 80 });
    expect(settings.scaleMode).toBe("percent");
    expect(settings.scale).toBe(80);
  });

  test("keeps known scale modes and drops unknown keys", () => {
    const settings = normalizePdfOutputSettings({ scaleMode: "mm", fitToPage: true } as never);
    expect(settings).toEqual(normalizePdfOutputSettings({ scaleMode: "mm" }));
    expect(settings.profiles.a4.scaleMode).toBe("mm");
  });

  test("applies the single margin of older versions to every side", () => {
    const settings = normalizePdfOutputSettings({
      margin: 12,
      marginLeft: 20,
      profiles: { "us-letter": { margin: 8 } },
    });
    expect(settings).toMatchObject({ marginTop: 12, marginRight: 12, marginBottom: 12, marginLeft: 20 });
    expect(settings.profiles["us-letter"]).toMatchObject({ marginTop: 8, marginLeft: 8 });
    expect(settings).not.toHaveProperty("margin");
  });

  test("leaves the monochrome chart out of the one-page file by default", () => {
    const profilesOf = (settings: PdfOutputSettingsInput) => {
      const { a4, fit } = normalizePdfOutputSettings(settings).profiles;
      return { a4: a4.monoChart, fit: fit.monoChart };
    };
    expect(profilesOf({})).toEqual({ a4: true, fit: false });
    expect(profilesOf({ paper: "fit" })).toEqual({ a4: true, fit: false });
    expect(profilesOf({ monoChart: true })).toEqual({ a4: true, fit: false });
    // Turned on for the one-page file on purpose.
    expect(profilesOf({ profiles: { fit: { monoChart: true } } })).toEqual({ a4: true, fit: true });
    expect(profilesOf({ paper: "fit", monoChart: true })).toEqual({ a4: true, fit: true });
    expect(switchPdfPaper(normalizePdfOutputSettings({}), "fit").monoChart).toBe(false);
  });

  test("passes the largest margin to templates that read a single one", () => {
    const asset = createPdfOutputSettingsAsset(normalizePdfOutputSettings({ margin: 10, marginBottom: 30 }));
    expect(JSON.parse(new TextDecoder().decode(asset.content))).toMatchObject({ margin: 30, marginTop: 10 });
  });
});
