import { describe, expect, test } from "vitest";

import { PdfAsset } from "~/lib/pattern/";

import { applyPdfOverrides, countPdfOverrides, diffPdfSettings } from "../presets/";
import { normalizePdfOutputSettings } from "../settings/";

import {
  coercePdfDesignValue,
  parsePdfDesignFields,
  pdfDesignImageNames,
  readPdfDesignFields,
  sanitizePdfDesignValues,
} from "./index.ts";

const FIELDS = JSON.stringify({
  groups: [
    {
      label: "Footer",
      fields: [
        { key: "brand", label: "Brand", type: "text", default: "Soft Grid" },
        { key: "logoSize", label: "Logo", type: "number", unit: "mm", min: 5, max: 60, default: 20 },
        { key: "showLeaf", type: "toggle", default: true },
        { key: "leaf", type: "image", default: "leaf.png" },
        { key: "corner", type: "select", options: ["left", { value: "right", label: "Right" }], default: "right" },
        { key: "accent", type: "color", default: "#3a743b" },
        { key: "brand", type: "text" },
        { label: "no key" },
      ],
    },
    { label: "Empty", fields: [] },
  ],
});

describe("parsePdfDesignFields", () => {
  test("reads the groups and fields, skipping invalid and duplicate ones", () => {
    const groups = parsePdfDesignFields(FIELDS);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.fields.map((field) => field.key)).toEqual([
      "brand",
      "logoSize",
      "showLeaf",
      "leaf",
      "corner",
      "accent",
    ]);
    const [, logo, leaf, , corner, accent] = groups[0]!.fields;
    expect(logo).toMatchObject({ label: "Logo", unit: "mm", min: 5, max: 60, default: 20 });
    expect(leaf).toMatchObject({ label: "showLeaf", default: true });
    expect(corner!.options).toEqual([
      { value: "left", label: "left" },
      { value: "right", label: "Right" },
    ]);
    expect(accent!.default).toBe("3A743B");
  });

  test("gives no fields for an invalid file", () => {
    expect(parsePdfDesignFields("not json")).toEqual([]);
    expect(parsePdfDesignFields("{}")).toEqual([]);
  });

  test("takes the first file among the asset lists", () => {
    const own = new PdfAsset({ fileName: "template-fields.json", content: new TextEncoder().encode(FIELDS) });
    expect(readPdfDesignFields([], [own])[0]!.fields).toHaveLength(6);
    expect(readPdfDesignFields([])).toEqual([]);
  });
});

describe("design values", () => {
  test("are coerced to the field type", () => {
    const field = parsePdfDesignFields(FIELDS)[0]!.fields.find((f) => f.key === "logoSize");
    expect(coercePdfDesignValue(field!, 100)).toBe(60);
    expect(coercePdfDesignValue(field!, "abc")).toBeUndefined();
  });

  test("keep only primitive values", () => {
    expect(sanitizePdfDesignValues({ a: "x", b: 2, c: true, d: {}, e: Number.NaN })).toEqual({ a: "x", b: 2, c: true });
    expect(sanitizePdfDesignValues(null)).toEqual({});
  });

  test("are kept in the output settings and overridden one by one", () => {
    const preset = normalizePdfOutputSettings({ design: { brand: "Soft Grid", logoSize: 20 } });
    const pattern = normalizePdfOutputSettings({ ...preset, design: { brand: "Soft Grid", logoSize: 25 } });

    const overrides = diffPdfSettings(preset, pattern);
    expect(overrides).toEqual({ design: { logoSize: 25 } });
    expect(countPdfOverrides(overrides)).toBe(1);

    // A new value in the preset reaches the pattern, the pattern's own value stays.
    const updated = normalizePdfOutputSettings({ ...preset, design: { brand: "SoftGrid", logoSize: 20 } });
    expect(applyPdfOverrides(updated, overrides).design).toEqual({ brand: "SoftGrid", logoSize: 25 });
  });

  test("image names come from the assets", () => {
    const asset = (fileName: string) => new PdfAsset({ fileName, content: new Uint8Array() });
    expect(pdfDesignImageNames([asset("logo.png"), asset("a.json")], [asset("Leaf.JPG"), asset("logo.png")])).toEqual([
      "Leaf.JPG",
      "logo.png",
    ]);
  });
});
