import { describe, expect, test } from "vitest";

import { DEFAULT_FLOSS_ESTIMATE_SETTINGS, FullStitch, FullStitchKind } from "~/lib/pattern/";
import type { Pattern } from "~/lib/pattern/";

import { PDF_FLOSS_USAGE_FILE_NAME, calculatePdfFlossUsage, createPdfFlossUsageAsset } from "./index.ts";

const full = (palindex: number, x: number) => new FullStitch({ x, y: 0, palindex, kind: FullStitchKind.Full });

// Only the parts of the pattern that the thread use depends on.
const pattern = {
  fabric: { count: 14 },
  palette: { length: 3 },
  layers: {
    items: [
      {
        fullstitches: [...Array.from({ length: 1000 }, (_, x) => full(0, x)), full(1, 0)],
        partstitches: [],
        linestitches: [],
        nodestitches: [],
      },
    ],
  },
} as unknown as Pattern;

describe("calculatePdfFlossUsage", () => {
  const usage = calculatePdfFlossUsage(pattern, DEFAULT_FLOSS_ESTIMATE_SETTINGS);

  test("gives a row for every palette item, unused ones are zero", () => {
    expect(usage.colors).toHaveLength(3);
    expect(usage.colors[0]!.meters).toBeGreaterThan(3);
    // A single cross still takes some thread.
    expect(usage.colors[1]).toMatchObject({ meters: 0.1, yards: 0.1, skeins: 1 });
    expect(usage.colors[2]).toMatchObject({ meters: 0, yards: 0, skeins: 0 });
  });

  test("compares Aida 11-20, coarser fabric takes more thread", () => {
    expect(usage.counts).toEqual([11, 14, 16, 18, 20]);
    const meters = usage.colors[0]!.byCount.map((use) => use.meters);
    expect(meters).toEqual([...meters].sort((a, b) => b - a));
    expect(usage.colors[0]!.byCount[1]!.meters).toBe(usage.colors[0]!.meters);
  });

  test("totals are sums of the rounded rows", () => {
    expect(usage.total.meters).toBeCloseTo(usage.colors[0]!.meters + usage.colors[1]!.meters);
    expect(usage.total.skeins).toBe(usage.colors[0]!.skeins + usage.colors[1]!.skeins);
    expect(usage.total.byCount).toHaveLength(5);
  });

  test("is passed to the template as JSON", () => {
    const asset = createPdfFlossUsageAsset(pattern, DEFAULT_FLOSS_ESTIMATE_SETTINGS);
    expect(asset.fileName).toBe(PDF_FLOSS_USAGE_FILE_NAME);
    expect(JSON.parse(new TextDecoder().decode(asset.content))).toEqual(usage);
  });
});
