import { describe, expect, test } from "vitest";

import { PdfAsset } from "~/lib/pattern/";

import {
  DEFAULT_PATTERN_META,
  PATTERN_META_FILE_NAME,
  createPatternMetaAsset,
  readPatternMeta,
  suggestCollection,
  suggestPatternMeta,
  suggestSku,
  withPatternMeta,
  withoutPatternImage,
} from "./index.ts";

const asset = (content: string) =>
  new PdfAsset({ fileName: PATTERN_META_FILE_NAME, content: new TextEncoder().encode(content) });

describe("Pattern metadata", () => {
  test("falls back to empty values when the file is missing or invalid", () => {
    expect(readPatternMeta([])).toEqual(DEFAULT_PATTERN_META);
    expect(readPatternMeta([asset("not json")])).toEqual(DEFAULT_PATTERN_META);
    expect(readPatternMeta([asset("null")])).toEqual(DEFAULT_PATTERN_META);
  });

  test("round-trips through a PDF asset", () => {
    const meta = {
      ...DEFAULT_PATTERN_META,
      patternId: "0b5f3f0e-6d0c-4b5a-9d59-3f1c2a7e8d10",
      sku: "SG-01SP001-D",
      collection: "Quiet Landscapes",
      set: "Open Sky",
      level: 1,
      levelLabel: "Beginner",
      materials: "Fabric: Aida 14, White",
      notes: "Use 2 strands",
    };
    const created = createPatternMetaAsset(meta);

    expect(created.fileName).toBe(PATTERN_META_FILE_NAME);
    expect(readPatternMeta([created])).toEqual(meta);
  });

  test("keeps only known keys with valid values", () => {
    const meta = readPatternMeta([asset('{"sku":"SG04","level":9,"extra":1,"notes":42}')]);
    expect(meta).toEqual({ ...DEFAULT_PATTERN_META, sku: "SG04" });
  });

  test("adds or replaces the metadata asset without touching other files", () => {
    const other = new PdfAsset({ fileName: "export-settings.json", content: new Uint8Array([1]) });

    const added = withPatternMeta([other], { ...DEFAULT_PATTERN_META, sku: "A1-B" });
    expect(added.map((file) => file.fileName)).toEqual(["export-settings.json", PATTERN_META_FILE_NAME]);

    const replaced = withPatternMeta(added, { ...DEFAULT_PATTERN_META, sku: "A2-B" });
    expect(replaced).toHaveLength(2);
    expect(replaced[0]).toBe(other);
    expect(readPatternMeta(replaced).sku).toBe("A2-B");
  });

  test.each([
    ["SG-01SP001-D", "SG-01SP001-D"],
    ["SG04-CR_WC-D Piggies.xsd", "SG04-CR_WC-D"],
    ["SG05_B3_D.embproj", "SG05_B3_D"],
    ["SG10-S06-D", "SG10-S06-D"],
    ["Piggies.xsd", ""],
    ["Pattern 2024", ""],
  ])("suggests the SKU from %s", (name, sku) => {
    expect(suggestSku(name)).toBe(sku);
  });

  test("suggests the SKU from the first name that has one", () => {
    expect(suggestSku(undefined, "Piggies", "SG04-H2_WC-D Piggies")).toBe("SG04-H2_WC-D");
  });

  test.each([
    ["SG-01SP001-D", "SG-01"],
    ["SG04-CR_WC-D", "SG04"],
    ["SG05_B3_D", "SG05"],
    ["", ""],
  ])("suggests the collection from %s", (sku, collection) => {
    expect(suggestCollection(sku)).toBe(collection);
  });
});

test("forgets only the removed image", () => {
  const meta = { ...DEFAULT_PATTERN_META, sku: "SG04-CR", qr: "pattern-qr.png", cover: "pattern-cover.jpg" };
  expect(withoutPatternImage(meta, "pattern-qr.png")).toEqual({ ...meta, qr: "" });
  expect(withoutPatternImage(meta, "pattern-meta.json")).toEqual(meta);
});

describe("Pattern metadata suggestions", () => {
  test("fills in only empty fields and reports them", () => {
    const { meta, suggested } = suggestPatternMeta({ ...DEFAULT_PATTERN_META }, "SG04-CR_WC-D Piggies.xsd");
    expect(meta.sku).toBe("SG04-CR_WC-D");
    expect(meta.collection).toBe("SG04");
    expect(suggested).toEqual(["sku", "collection"]);

    const kept = suggestPatternMeta({ ...DEFAULT_PATTERN_META, collection: "Farm" }, "SG04-CR_WC-D");
    expect(kept.meta.collection).toBe("Farm");
    expect(kept.suggested).toEqual(["sku"]);
  });

  test("suggests nothing when no name has a SKU", () => {
    expect(suggestPatternMeta({ ...DEFAULT_PATTERN_META }, "Piggies").suggested).toEqual([]);
  });
});
