import type { FlossUsage } from "./floss-usage.ts";

const CM_PER_INCH = 2.54;
const CM_PER_YARD = 91.44;

/**
 * Thread length one stitch takes, in cell sizes, for a single pass of the needle (front and back of the fabric).
 *
 * - full cross: two diagonals on the front (√2 each) and two cell sides on the back;
 * - half: one diagonal on the front and one cell side on the back;
 * - quarter: half a diagonal on the front and half a cell side on the back;
 * - petite: a full cross over a quarter of the cell, so half the length of a full cross;
 * - french knot: the wraps around the needle plus the pass to the back, about as much as a full cross;
 * - bead: one pass through the bead, about as much as a half stitch.
 *
 * Back and straight stitches take their own length twice: on the front and on the back.
 */
export const STITCH_LENGTH_IN_CELLS = Object.freeze({
  full: 2 * Math.SQRT2 + 2,
  half: Math.SQRT2 + 1,
  quarter: (Math.SQRT2 + 1) / 2,
  petite: Math.SQRT2 + 1,
  frenchKnot: 2 * Math.SQRT2 + 2,
  bead: Math.SQRT2 + 1,
  linePerCellLength: 2,
});

/** How skeins are rounded: up to a half or a whole skein. */
export type SkeinRounding = "half" | "whole";

/** Settings of the skein estimate. */
export interface FlossEstimateSettings {
  /** Strands used for full, half, quarter and petite stitches and french knots. */
  crossStrands: number;
  /** Strands used for back and straight stitches. */
  lineStrands: number;
  /** Strands used to attach beads. */
  beadStrands: number;
  /** Strands in a skein. */
  skeinStrands: number;
  /** Skein length, in meters. */
  skeinLength: number;
  /** Extra thread for tails, starts and travelling on the back, in percent. */
  reserve: number;
  /** How the skein count is rounded up. */
  rounding: SkeinRounding;
}

/**
 * DMC stranded cotton (6 strands, 8 m).
 * The reserve matches the thread use in SoftGrid PDFs made with Pattern Maker within ±2% per color.
 */
export const DEFAULT_FLOSS_ESTIMATE_SETTINGS: Readonly<FlossEstimateSettings> = Object.freeze({
  crossStrands: 2,
  lineStrands: 1,
  beadStrands: 1,
  skeinStrands: 6,
  skeinLength: 8,
  reserve: 16,
  rounding: "whole",
});

/** Aida fabric counts the thread use is compared for. */
export const AIDA_COUNTS: readonly number[] = Object.freeze([11, 14, 16, 18, 20]);

/** How much thread one palette color needs. */
export interface FlossEstimate {
  palindex: number;
  /** The length of a full-thickness (all strands) thread, as it is sold in a skein, in meters. */
  meters: number;
  /** The same length, in yards. */
  yards: number;
  /** The exact number of skeins. */
  skeins: number;
  /** The number of skeins to buy: `skeins` rounded up, but at least one skein if the color is used. */
  skeinsToBuy: number;
}

/**
 * Estimates how much thread every palette color needs.
 *
 * The length of every stitch is multiplied by the number of strands, so the result is the length of separate strands.
 * Dividing it by the number of strands in a skein gives the length of the skein thread to cut, as Pattern Maker shows it.
 *
 * @param usage - The stitch counts of every palette color, see `calculateFlossUsage`.
 * @param fabricCount - The fabric count (stitches per inch).
 * @param settings - The estimate settings.
 */
export function estimateFloss(
  usage: readonly FlossUsage[],
  fabricCount: number,
  settings: FlossEstimateSettings = DEFAULT_FLOSS_ESTIMATE_SETTINGS,
): FlossEstimate[] {
  const cellCm = fabricCount > 0 ? CM_PER_INCH / fabricCount : 0;
  const skeinStrands = Math.max(1, settings.skeinStrands);
  const reserve = 1 + Math.max(0, settings.reserve) / 100;
  const L = STITCH_LENGTH_IN_CELLS;

  return usage.map((item) => {
    const crossCells =
      item.full * L.full +
      item.half * L.half +
      item.quarter * L.quarter +
      item.petite * L.petite +
      item.frenchKnots * L.frenchKnot;
    // Line lengths are already in centimeters.
    const lineCm = (item.backLength + item.straightLength) * L.linePerCellLength;
    const beadCells = item.beads * L.bead;

    const strandCm =
      (crossCells * cellCm * settings.crossStrands +
        lineCm * settings.lineStrands +
        beadCells * cellCm * settings.beadStrands) *
      reserve;
    const meters = strandCm / skeinStrands / 100;
    const skeins = settings.skeinLength > 0 ? meters / settings.skeinLength : 0;

    return {
      palindex: item.palindex,
      meters,
      yards: (meters * 100) / CM_PER_YARD,
      skeins,
      skeinsToBuy: roundSkeins(skeins, settings.rounding),
    };
  });
}

/** Rounds the skein count up to a half or a whole skein. Any used color needs at least that much. */
export function roundSkeins(skeins: number, rounding: SkeinRounding): number {
  if (skeins <= 0) return 0;
  const step = rounding === "half" ? 0.5 : 1;
  // Subtract a tiny epsilon so that floating point noise (e.g. 2.0000000001) doesn't add a whole step.
  return Math.max(step, Math.ceil(skeins / step - 1e-9) * step);
}

/** Rounds a thread length to tenths. Any used color needs at least 0.1, so that it never shows as "not used". */
export function roundThreadLength(length: number): number {
  if (length <= 0) return 0;
  return Math.max(0.1, Math.round(length * 10) / 10);
}
