import { describe, expect, test } from "vitest";

import { PdfAsset } from "~/lib/pattern/";

import { DEFAULT_PDF_OUTPUT_SETTINGS } from "../settings/";

import { MemoryPdfPresetStorage, PDF_PRESET_KEPT_VERSIONS, PdfPresetLibrary } from "./library.ts";

import {
  BUILTIN_PDF_PRESET_ID,
  InvalidPdfPresetError,
  applyPdfOverrides,
  createBuiltinPdfPreset,
  createPdfPresetRefAsset,
  diffPdfSettings,
  mergePdfAssets,
  packPdfPreset,
  pdfPresetMatches,
  readPdfPresetRef,
  sortPdfPresets,
  unpackPdfPreset,
} from "./index.ts";
import type { PdfPreset } from "./index.ts";

const bytes = (text: string) => new TextEncoder().encode(text);

function preset(overrides: Partial<PdfPreset> = {}): PdfPreset {
  return {
    id: "softgrid-abc",
    name: "SoftGrid",
    version: 1,
    updatedAt: "2026-12-17T00:00:00.000Z",
    rule: { minSize: 0, maxSize: 100 },
    template: "#let x = 1",
    settings: { ...DEFAULT_PDF_OUTPUT_SETTINGS, paper: "us-letter" },
    files: [new PdfAsset({ fileName: "notes.txt", content: bytes("notes") })],
    fonts: [new PdfAsset({ fileName: "Brand.ttf", content: new Uint8Array([1, 2, 3]) })],
    images: [new PdfAsset({ fileName: "logo.png", content: new Uint8Array([4, 5]) })],
    ...overrides,
  };
}

describe("PDF preset file", () => {
  test("round-trips through a .sgtpl file", () => {
    const original = preset();
    expect(unpackPdfPreset(packPdfPreset(original))).toEqual(original);
  });

  test("rejects files that are not presets", () => {
    expect(() => unpackPdfPreset(bytes("hello"))).toThrow(InvalidPdfPresetError);
  });
});

describe("PDF preset rules", () => {
  test("matches by the larger side of the pattern", () => {
    expect(pdfPresetMatches({ minSize: 0, maxSize: 100 }, 90, 100)).toBe(true);
    expect(pdfPresetMatches({ minSize: 0, maxSize: 100 }, 90, 101)).toBe(false);
    expect(pdfPresetMatches({ minSize: 101, maxSize: 0 }, 150, 80)).toBe(true);
    expect(pdfPresetMatches({ minSize: 0, maxSize: 0 }, 500, 500)).toBe(true);
  });

  test("puts the matching presets with a rule first", () => {
    const presets = [
      { name: "Embroiderly", rule: { minSize: 0, maxSize: 0 } },
      { name: "Large", rule: { minSize: 101, maxSize: 0 } },
      { name: "Small", rule: { minSize: 0, maxSize: 100 } },
    ];
    expect(sortPdfPresets(presets, 90, 90).map((p) => p.name)).toEqual(["Small", "Embroiderly", "Large"]);
    expect(sortPdfPresets(presets, 150, 90).map((p) => p.name)).toEqual(["Large", "Embroiderly", "Small"]);
  });
});

describe("Pattern overrides", () => {
  test("keep only the settings that differ from the preset", () => {
    const base = { ...DEFAULT_PDF_OUTPUT_SETTINGS };
    const settings = { ...base, scale: 80, colorChart: false };
    const overrides = diffPdfSettings(base, settings);

    expect(overrides).toEqual({ scale: 80, colorChart: false });
    expect(applyPdfOverrides(base, overrides)).toEqual(settings);
  });

  test("survive an update of the preset", () => {
    const updated = { ...DEFAULT_PDF_OUTPUT_SETTINGS, margin: 10 };
    expect(applyPdfOverrides(updated, { scale: 80 })).toEqual({ ...updated, scale: 80 });
  });

  test("round-trip through the reference asset", () => {
    const ref = { id: "a", version: 3, overrides: { scale: 80 }, templateOverride: true };
    expect(readPdfPresetRef([createPdfPresetRefAsset(ref)])).toEqual(ref);
    expect(readPdfPresetRef([])).toBeUndefined();
  });

  test("merge assets by name, later lists win", () => {
    const a = new PdfAsset({ fileName: "a", content: new Uint8Array([1]) });
    const b = new PdfAsset({ fileName: "b", content: new Uint8Array([2]) });
    const a2 = new PdfAsset({ fileName: "a", content: new Uint8Array([3]) });
    expect(mergePdfAssets([a, b], [a2])).toEqual([a2, b]);
  });
});

describe("PDF preset library", () => {
  const builtin = createBuiltinPdfPreset("#default");

  test("lists the built-in preset and the latest versions", async () => {
    const library = new PdfPresetLibrary(new MemoryPdfPresetStorage(), builtin);
    const saved = await library.save(preset());
    await library.save({ ...saved, template: "#v2" });

    const list = await library.list();
    expect(list.map((p) => [p.id, p.version, p.template])).toEqual([
      [BUILTIN_PDF_PRESET_ID, 1, "#default"],
      ["softgrid-abc", 2, "#v2"],
    ]);
  });

  test("restores an older version as the latest one", async () => {
    const library = new PdfPresetLibrary(new MemoryPdfPresetStorage(), builtin);
    await library.save(preset({ template: "#v1" }));
    await library.save(preset({ template: "#v2" }));
    const restored = await library.restore("softgrid-abc", 1);

    expect(restored.version).toBe(3);
    expect((await library.get("softgrid-abc"))?.template).toBe("#v1");
    expect((await library.versions("softgrid-abc")).map((v) => v.version)).toEqual([3, 2, 1]);
  });

  test("keeps a limited number of versions", async () => {
    const library = new PdfPresetLibrary(new MemoryPdfPresetStorage(), builtin);
    for (let i = 0; i < PDF_PRESET_KEPT_VERSIONS + 3; i++) await library.save(preset());
    const versions = (await library.versions("softgrid-abc")).map((v) => v.version);
    expect(versions).toHaveLength(PDF_PRESET_KEPT_VERSIONS);
    expect(versions[0]).toBe(PDF_PRESET_KEPT_VERSIONS + 3);
  });

  test("imports a newer version over the old one, but not an older one", async () => {
    const library = new PdfPresetLibrary(new MemoryPdfPresetStorage(), builtin);
    expect((await library.import(packPdfPreset(preset({ version: 2 })))).status).toBe("added");
    expect((await library.import(packPdfPreset(preset({ version: 5, template: "#v5" })))).status).toBe("updated");
    expect((await library.get("softgrid-abc"))?.template).toBe("#v5");

    const outdated = await library.import(packPdfPreset(preset({ version: 4, template: "#v4" })));
    expect(outdated.status).toBe("outdated");
    expect((await library.get("softgrid-abc"))?.template).toBe("#v5");

    const forced = await library.import(packPdfPreset(preset({ version: 4, template: "#v4" })), { force: true });
    expect(forced.preset.version).toBe(6);
    expect((await library.get("softgrid-abc"))?.template).toBe("#v4");
  });

  test("duplicates, renames and deletes", async () => {
    const library = new PdfPresetLibrary(new MemoryPdfPresetStorage(), builtin);
    const copy = await library.duplicate(BUILTIN_PDF_PRESET_ID, "My preset");
    expect(copy.id).not.toBe(BUILTIN_PDF_PRESET_ID);
    expect(copy.template).toBe("#default");

    const renamed = await library.rename(copy.id, "Renamed");
    expect(renamed.name).toBe("Renamed");
    expect(renamed.version).toBe(2);

    await library.delete(copy.id);
    expect((await library.list()).map((p) => p.id)).toEqual([BUILTIN_PDF_PRESET_ID]);
    await expect(library.delete(BUILTIN_PDF_PRESET_ID)).rejects.toThrow();
  });
});
