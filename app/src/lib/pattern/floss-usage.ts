import { FullStitchKind, LineStitchKind, NodeStitchKind, PartStitchKind } from "./stitches.ts";
import type { FullStitch, LineStitch, NodeStitch, PartStitch } from "./stitches.ts";

const CM_PER_INCH = 2.54;

/** How much of one palette color a pattern uses. */
export interface FlossUsage {
  palindex: number;
  full: number;
  half: number;
  quarter: number;
  petite: number;
  /** The total length of back stitches, in centimeters. */
  backLength: number;
  /** The total length of straight stitches, in centimeters. */
  straightLength: number;
  frenchKnots: number;
  beads: number;
}

interface StitchesSource {
  fullstitches: readonly FullStitch[];
  partstitches: readonly PartStitch[];
  linestitches: readonly LineStitch[];
  nodestitches: readonly NodeStitch[];
}

/**
 * Counts stitches of every palette color in all given layers.
 *
 * For the thread use pass `Layers.flattenVisible`, so that it has exactly the stitches of the chart:
 * without hidden layers and stitches covered by upper layers.
 *
 * @param paletteSize - The number of palette items. Every item gets a row, even if it is not used.
 * @param layers - The layers to count stitches in.
 * @param fabricCount - The fabric count (stitches per inch), used to convert line lengths to centimeters.
 * @returns The usage of each palette item, indexed by `palindex`.
 */
export function calculateFlossUsage(
  paletteSize: number,
  layers: Iterable<StitchesSource>,
  fabricCount: number,
): FlossUsage[] {
  const usage = Array.from({ length: paletteSize }, (_, palindex) => ({
    palindex,
    full: 0,
    half: 0,
    quarter: 0,
    petite: 0,
    backLength: 0,
    straightLength: 0,
    frenchKnots: 0,
    beads: 0,
  }));
  const cmPerStitch = fabricCount > 0 ? CM_PER_INCH / fabricCount : 0;

  for (const layer of layers) {
    for (const stitch of layer.fullstitches) {
      const item = usage[stitch.palindex];
      if (!item) continue;
      if (stitch.kind === FullStitchKind.Full) item.full++;
      else item.petite++;
    }
    for (const stitch of layer.partstitches) {
      const item = usage[stitch.palindex];
      if (!item) continue;
      if (stitch.kind === PartStitchKind.Half) item.half++;
      else item.quarter++;
    }
    for (const stitch of layer.linestitches) {
      const item = usage[stitch.palindex];
      if (!item) continue;
      const length = Math.hypot(stitch.x[1] - stitch.x[0], stitch.y[1] - stitch.y[0]) * cmPerStitch;
      if (stitch.kind === LineStitchKind.Back) item.backLength += length;
      else item.straightLength += length;
    }
    for (const stitch of layer.nodestitches) {
      const item = usage[stitch.palindex];
      if (!item) continue;
      if (stitch.kind === NodeStitchKind.FrenchKnot) item.frenchKnots++;
      else item.beads++;
    }
  }

  return usage;
}

/**
 * Finds palette items that have no stitches in any layer (hidden layers included).
 *
 * @param paletteSize - The number of palette items.
 * @param layers - The layers to look for stitches in.
 * @returns The indexes of unused palette items, in ascending order.
 */
export function findUnusedPalindexes(paletteSize: number, layers: Iterable<StitchesSource>): number[] {
  const used = new Set<number>();
  for (const layer of layers) {
    for (const stitch of layer.fullstitches) used.add(stitch.palindex);
    for (const stitch of layer.partstitches) used.add(stitch.palindex);
    for (const stitch of layer.linestitches) used.add(stitch.palindex);
    for (const stitch of layer.nodestitches) used.add(stitch.palindex);
  }
  return Array.from({ length: paletteSize }, (_, palindex) => palindex).filter((palindex) => !used.has(palindex));
}
