import { describe, expect, test } from "vitest";

import { DEFAULT_FLOSS_ESTIMATE_SETTINGS, estimateFloss, roundSkeins, roundThreadLength } from "./floss-estimate.ts";
import type { FlossUsage } from "./floss-usage.ts";

const usage = (counts: Partial<FlossUsage>): FlossUsage => ({
  palindex: 0,
  full: 0,
  half: 0,
  quarter: 0,
  petite: 0,
  backLength: 0,
  straightLength: 0,
  frenchKnots: 0,
  beads: 0,
  ...counts,
});

describe("estimateFloss", () => {
  test("matches the thread use of a 90x90 SoftGrid pattern made with Pattern Maker (14 ct, 2 strands, 27.6 m)", () => {
    const [estimate] = estimateFloss([usage({ full: 90 * 90 })], 14);
    // Pattern Maker rounds every color separately, so a small difference is expected.
    expect(estimate!.meters).toBeGreaterThan(26.5);
    expect(estimate!.meters).toBeLessThan(28.5);
    expect(estimate!.yards).toBeCloseTo(estimate!.meters / 0.9144);
  });

  test("uses more thread on coarser fabric and with more strands", () => {
    const [on14] = estimateFloss([usage({ full: 1000 })], 14);
    const [on11] = estimateFloss([usage({ full: 1000 })], 11);
    const [threeStrands] = estimateFloss([usage({ full: 1000 })], 14, {
      ...DEFAULT_FLOSS_ESTIMATE_SETTINGS,
      crossStrands: 3,
    });
    expect(on11!.meters).toBeCloseTo((on14!.meters * 14) / 11);
    expect(threeStrands!.meters).toBeCloseTo(on14!.meters * 1.5);
  });

  test("counts back stitches with their own strands, twice their length", () => {
    const settings = { ...DEFAULT_FLOSS_ESTIMATE_SETTINGS, reserve: 0, lineStrands: 1, skeinStrands: 6 };
    // 600 cm of back stitches, 1 strand: 1200 cm of strand = 200 cm of 6-strand thread.
    const [estimate] = estimateFloss([usage({ backLength: 600 })], 14, settings);
    expect(estimate!.meters).toBeCloseTo(2);
  });

  test("adds the reserve and converts to skeins", () => {
    const base = { ...DEFAULT_FLOSS_ESTIMATE_SETTINGS, reserve: 0 };
    const [plain] = estimateFloss([usage({ full: 5000 })], 14, base);
    const [reserved] = estimateFloss([usage({ full: 5000 })], 14, { ...base, reserve: 20 });
    expect(reserved!.meters).toBeCloseTo(plain!.meters * 1.2);
    expect(plain!.skeins).toBeCloseTo(plain!.meters / 8);
  });

  test("returns zeros for unused colors", () => {
    const [estimate] = estimateFloss([usage({})], 14);
    expect(estimate).toMatchObject({ meters: 0, yards: 0, skeins: 0, skeinsToBuy: 0 });
  });
});

describe("roundSkeins", () => {
  test("rounds up to the step, at least one step for a used color", () => {
    expect(roundSkeins(0, "whole")).toBe(0);
    expect(roundSkeins(0.05, "whole")).toBe(1);
    expect(roundSkeins(0.05, "half")).toBe(0.5);
    expect(roundSkeins(1.2, "half")).toBe(1.5);
    expect(roundSkeins(1.6, "whole")).toBe(2);
    expect(roundSkeins(2, "whole")).toBe(2);
  });
});

describe("roundThreadLength", () => {
  test("rounds to tenths, at least 0.1 for a used color", () => {
    expect(roundThreadLength(0)).toBe(0);
    expect(roundThreadLength(0.02)).toBe(0.1);
    expect(roundThreadLength(0.16)).toBe(0.2);
    expect(roundThreadLength(3.44)).toBe(3.4);
  });
});
