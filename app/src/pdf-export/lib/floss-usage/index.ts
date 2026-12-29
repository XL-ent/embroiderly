import { AIDA_COUNTS, PdfAsset, calculateFlossUsage, estimateFloss, roundThreadLength } from "~/lib/pattern/";
import type { FlossEstimateSettings, Pattern } from "~/lib/pattern/";

/**
 * The name of the file through which the thread use is passed to the Typst template.
 * The template reads it with `json("floss-usage.json")`.
 * The file is generated from the pattern every time the export dialog opens, so it is never saved with the template.
 */
export const PDF_FLOSS_USAGE_FILE_NAME = "floss-usage.json";

interface ThreadUse {
  meters: number;
  yards: number;
  skeins: number;
}

/** What the template gets in `floss-usage.json`. */
export interface PdfFlossUsage {
  /** The fabric count of the pattern. */
  fabricCount: number;
  /** Strands for crosses and back stitches, as set in the floss usage window. */
  crossStrands: number;
  lineStrands: number;
  /** The reserve, in percent. */
  reserve: number;
  /** Fabric counts in `byCount`. */
  counts: number[];
  /** Thread use of every palette item, indexed by `palindex`. */
  colors: (ThreadUse & { byCount: ThreadUse[] })[];
  /** Totals for the pattern fabric count and for every count in `counts`. */
  total: ThreadUse & { byCount: ThreadUse[] };
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const toThreadUse = (estimate: { meters: number; yards: number; skeinsToBuy: number }): ThreadUse => ({
  meters: roundThreadLength(estimate.meters),
  yards: roundThreadLength(estimate.yards),
  skeins: estimate.skeinsToBuy,
});

/** Sums the rounded values, so that the totals match the rows in the PDF. */
function total(uses: ThreadUse[]): ThreadUse {
  let meters = 0;
  let yards = 0;
  let skeins = 0;
  for (const use of uses) {
    meters += use.meters;
    yards += use.yards;
    skeins += use.skeins;
  }
  return { meters: round1(meters), yards: round1(yards), skeins };
}

/** Calculates the thread use of a pattern for the PDF template. */
export function calculatePdfFlossUsage(pattern: Pattern, settings: FlossEstimateSettings): PdfFlossUsage {
  const { palette, layers, fabric } = pattern;
  // The same stitches as in the chart: nobody has to buy thread for hidden and covered ones.
  const visible = [layers.flattenVisible()];
  const estimateFor = (count: number) =>
    estimateFloss(calculateFlossUsage(palette.length, visible, count), count, settings).map((estimate) =>
      toThreadUse(estimate),
    );

  const own = estimateFor(fabric.count);
  const perCount = AIDA_COUNTS.map((count) => estimateFor(count));

  const colors = own.map((use, palindex) => {
    const byCount = perCount.map((uses) => uses[palindex]!);
    return { meters: use.meters, yards: use.yards, skeins: use.skeins, byCount };
  });
  const ownTotal = total(own);

  return {
    fabricCount: fabric.count,
    crossStrands: settings.crossStrands,
    lineStrands: settings.lineStrands,
    reserve: settings.reserve,
    counts: [...AIDA_COUNTS],
    colors,
    total: {
      meters: ownTotal.meters,
      yards: ownTotal.yards,
      skeins: ownTotal.skeins,
      byCount: perCount.map((uses) => total(uses)),
    },
  };
}

const encoder = new TextEncoder();

/** Creates the PDF asset that carries the thread use into the Typst world. */
export function createPdfFlossUsageAsset(pattern: Pattern, settings: FlossEstimateSettings): PdfAsset {
  return new PdfAsset({
    fileName: PDF_FLOSS_USAGE_FILE_NAME,
    content: encoder.encode(JSON.stringify(calculatePdfFlossUsage(pattern, settings))),
  });
}
