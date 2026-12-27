import type { ColorUsage, StitchCounts } from "@embroiderly/pdf-export";

import { describe, expect, test } from "vitest";

import { Fabric } from "~/lib/pattern/";

import { DEFAULT_PATTERN_META } from "../meta/";
import { DEFAULT_PDF_OUTPUT_SETTINGS, createPdfOutputSettingsAsset, readPdfOutputSettings } from "../settings/";

import {
  createStudioData,
  readStudioPatternId,
  sha256Hex,
  studioPages,
  studioPdfFileName,
  studioPdfSettings,
} from "./index.ts";

const counts = (data: Partial<StitchCounts>): StitchCounts => ({
  full: 0,
  petite: 0,
  half: 0,
  quarter: 0,
  back: 0,
  straight: 0,
  frenchKnots: 0,
  beads: 0,
  ...data,
});

describe("Export for the studio", () => {
  test("names raw chart files differently from the final ones", () => {
    expect(studioPdfFileName("SG04-LU", "a4")).toBe("SG04-LU-A4-chart.pdf");
    expect(studioPdfFileName("SG04-LU", "us-letter")).toBe("SG04-LU-US_Letter-chart.pdf");
    expect(studioPdfFileName("SG04-LU", "fit")).toBe("SG04-LU-Full_Chart-chart.pdf");
  });

  test("always includes both charts, except for the one-page file", () => {
    const defaults = structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS);
    const settings = { ...defaults, paper: "a4" as const, colorChart: false, monoChart: false, scale: 170 };

    const a4 = studioPdfSettings(settings, "a4");
    expect(a4).toMatchObject({ paper: "a4", colorChart: true, monoChart: true, scale: 170 });
    expect(studioPdfSettings(settings, "us-letter")).toMatchObject({ colorChart: true, monoChart: true });
    expect(studioPdfSettings(settings, "fit")).toMatchObject({ paper: "fit", colorChart: true, monoChart: false });
  });

  test("passes the studio mode to the template, but doesn't keep it in the settings", () => {
    const asset = createPdfOutputSettingsAsset(structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS), true);
    expect(JSON.parse(new TextDecoder().decode(asset.content))).toMatchObject({ studio: true });
    expect(readPdfOutputSettings([asset])).not.toHaveProperty("studio");

    const usual = createPdfOutputSettingsAsset(structuredClone(DEFAULT_PDF_OUTPUT_SETTINGS));
    expect(JSON.parse(new TextDecoder().decode(usual.content))).not.toHaveProperty("studio");
  });

  test("numbers pages from 1 and refuses unknown ones", () => {
    expect(studioPages(["chart-color", "legend"])).toEqual([
      { n: 1, role: "chart-color" },
      { n: 2, role: "legend" },
    ]);
    expect(() => studioPages(["chart-color", null])).toThrow("Page 2");
  });

  test("calculates SHA-256", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  test("describes the pattern", () => {
    const use = (meters: number, yards: number) => ({ meters, yards, skeins: 1 });
    const colors: ColorUsage[] = [
      { brand: "DMC", number: "310", name: "Black", color: "2c3225", counts: counts({ full: 10, half: 2 }) },
      { brand: "DMC", number: "B5200", name: "Snow White", color: "FFFFFF", counts: counts({ full: 5, back: 3 }) },
    ];
    const data = createStudioData({
      meta: { ...DEFAULT_PATTERN_META, patternId: "id", sku: "SG04-LU", collection: "Quiet Botanicals" },
      title: "Sage Lupines",
      app: "embroiderly 1.0.0",
      exportedAt: new Date("2026-12-26T10:00:00Z"),
      fabric: new Fabric(),
      colors,
      thread: {
        strands: 2,
        reserve: 20,
        counts: [11, 14],
        colors: [
          { meters: 1.2, yards: 1.3, byCount: [use(1.5, 1.7), use(1.2, 1.3)] },
          { meters: 0.5, yards: 0.6, byCount: [use(0.7, 0.7), use(0.5, 0.6)] },
        ],
      },
      files: [],
      preview: { name: "SG04-LU-preview.png", sha256: "00", width: 10, height: 10 },
    });

    expect(data).toMatchObject({
      format: 1,
      patternId: "id",
      exportedAt: "2026-12-26T10:00:00.000Z",
      hints: { sku: "SG04-LU", title: "Sage Lupines", collection: "Quiet Botanicals" },
      grid: { width: 100, height: 100 },
      fabric: { count: 14, kind: "Aida", color: "White", rgb: "#FFFFFF" },
      stitches: { full: 15, half: 2, back: 3 },
      thread: { strands: 2, reserve: 20, counts: [11, 14] },
    });
    expect(data.colors[0]).toMatchObject({ code: "310", rgb: "#2C3225", stitches: 12 });
    expect(data.colors[1]).toMatchObject({ code: "B5200", stitches: 5 });
    // Only lengths go to the studio, without the skeins.
    expect(data.colors[1]!.thread).toEqual({
      meters: 0.5,
      yards: 0.6,
      byCount: [
        { meters: 0.7, yards: 0.7 },
        { meters: 0.5, yards: 0.6 },
      ],
    });
    expect(readStudioPatternId(JSON.stringify(data))).toBe("id");
  });

  test("ignores a broken data file", () => {
    expect(readStudioPatternId("")).toBe("");
    expect(readStudioPatternId("null")).toBe("");
    expect(readStudioPatternId('{"patternId":1}')).toBe("");
  });
});
