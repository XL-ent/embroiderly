import { describe, expect, test } from "vitest";

import { PdfAsset } from "~/lib/pattern/";

import { DEFAULT_PDF_OUTPUT_SETTINGS, normalizePdfOutputSettings, switchPdfPaper } from "../settings/";

import { MemoryPdfPresetStorage, PDF_PRESET_KEPT_VERSIONS, PdfPresetLibrary } from "./library.ts";

import {
  BUILTIN_PDF_PRESET_ID,
  CUSTOM_PDF_PRESET_VALUE,
  InvalidPdfPresetError,
  applyPdfOverrides,
  countPdfOverrides,
  createBuiltinPdfPreset,
  createPdfPresetId,
  createPdfPresetRefAsset,
  diffPdfSettings,
  mergePdfAssets,
  packPdfPreset,
  pdfPresetMatches,
  pdfPresetSizeCategory,
  pickPdfPresetBySize,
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
  const base = normalizePdfOutputSettings({});

  test("keep only the settings that differ from the preset", () => {
    const settings = normalizePdfOutputSettings({ ...base, scale: 80, colorChart: false });
    const overrides = diffPdfSettings(base, settings);

    expect(overrides).toEqual({ profiles: { a4: { scale: 80, colorChart: false } } });
    expect(countPdfOverrides(overrides)).toBe(2);
    expect(applyPdfOverrides(base, overrides)).toEqual(settings);
  });

  test("survive an update of the preset", () => {
    const updated = applyPdfOverrides(base, { profiles: { a4: { marginTop: 10 } } });
    const result = applyPdfOverrides(updated, { profiles: { a4: { scale: 80 } } });
    expect(result.marginTop).toBe(10);
    expect(result.scale).toBe(80);
  });

  test("keep page and scale values per paper", () => {
    let settings = normalizePdfOutputSettings({ ...base, marginTop: 12 }); // A4.
    settings = switchPdfPaper(settings, "us-letter");
    expect(settings.marginTop).toBe(base.marginTop);
    settings = normalizePdfOutputSettings({ ...settings, marginTop: 8, scale: 90 }); // Letter.
    settings = switchPdfPaper(settings, "a4");
    expect(settings).toMatchObject({ paper: "a4", marginTop: 12, scale: 150 });

    const overrides = diffPdfSettings(base, settings);
    expect(overrides).toEqual({ profiles: { a4: { marginTop: 12 }, "us-letter": { marginTop: 8, scale: 90 } } });
    expect(countPdfOverrides(overrides)).toBe(3);
    // Only switching the paper is not a change of the preset.
    expect(countPdfOverrides(diffPdfSettings(base, switchPdfPaper(base, "us-letter")))).toBe(0);

    // A preset update of the Letter scale doesn't override the pattern's own Letter scale, but A4 picks it up.
    const updated = applyPdfOverrides(base, { profiles: { a4: { cellSize: 3 }, "us-letter": { scale: 70 } } });
    const result = applyPdfOverrides(updated, overrides);
    expect(result.profiles["us-letter"]).toMatchObject({ marginTop: 8, scale: 90 });
    expect(result).toMatchObject({ paper: "a4", marginTop: 12, cellSize: 3 });
  });

  test("move legacy top-level page values into the profile of their paper", () => {
    const result = applyPdfOverrides(base, { paper: "us-letter", margin: 15 });
    expect(result).toMatchObject({
      paper: "us-letter",
      marginTop: 15,
      marginRight: 15,
      marginBottom: 15,
      marginLeft: 15,
    });
    expect(result.profiles.a4.marginTop).toBe(base.marginTop);

    const inProfile = applyPdfOverrides(base, { profiles: { a4: { margin: 7 } } });
    expect(inProfile).toMatchObject({ marginTop: 7, marginLeft: 7 });
    expect(countPdfOverrides(diffPdfSettings(base, inProfile))).toBe(4);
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

describe("Size categories", () => {
  test("map rules to categories", () => {
    expect(pdfPresetSizeCategory({ minSize: 0, maxSize: 0 })).toBe("any");
    expect(pdfPresetSizeCategory({ minSize: 0, maxSize: 100 })).toBe("small");
    expect(pdfPresetSizeCategory({ minSize: 101, maxSize: 200 })).toBe("medium");
    expect(pdfPresetSizeCategory({ minSize: 201, maxSize: 0 })).toBe("large");
    expect(pdfPresetSizeCategory({ minSize: 50, maxSize: 150 })).toBe("custom");
  });

  test("pick the preset by the pattern size", () => {
    const presets = [
      preset({ id: "any", name: "Any", rule: { minSize: 0, maxSize: 0 } }),
      preset({ id: "small", name: "Small", rule: { minSize: 0, maxSize: 100 } }),
      preset({ id: "medium", name: "Medium", rule: { minSize: 101, maxSize: 200 } }),
    ];
    expect(pickPdfPresetBySize(presets, 80, 100)?.id).toBe("small");
    expect(pickPdfPresetBySize(presets, 90, 150)?.id).toBe("medium");
    // No preset for large patterns: nothing is picked, the pattern keeps the default.
    expect(pickPdfPresetBySize(presets, 300, 250)).toBeUndefined();
  });
});

describe("CUSTOM_PDF_PRESET_VALUE", () => {
  test("is not empty, because the select refuses items with an empty value", () => {
    expect(CUSTOM_PDF_PRESET_VALUE).not.toBe("");
  });

  test("never equals a preset ID", () => {
    expect(CUSTOM_PDF_PRESET_VALUE).not.toBe(BUILTIN_PDF_PRESET_ID);
    for (const name of ["", "__custom__", "Custom", "Мій пресет"]) {
      expect(createPdfPresetId(name)).not.toBe(CUSTOM_PDF_PRESET_VALUE);
    }
  });
});
