import { isEqual } from "es-toolkit";

import { PatternPdf } from "~/lib/pattern/";
import type { PdfAsset } from "~/lib/pattern/";

/** The state of the PDF export dialog: the PDF with unsaved changes, and the one they are compared with. */
export interface PdfExportState {
  pdf: PatternPdf;
  saved: PatternPdf;
}

/**
 * Combines two sets of changes made to the same PDF in different windows.
 * Each asset is taken as a whole. What was changed in both is taken from `mine`.
 * @param base The PDF both have started from.
 */
export function mergePatternPdf(base: PatternPdf, mine: PatternPdf, theirs: PatternPdf): PatternPdf {
  return new PatternPdf({
    template: mine.template === base.template ? theirs.template : mine.template,
    files: mergeAssets(base.files, mine.files, theirs.files),
    fonts: mergeAssets(base.fonts, mine.fonts, theirs.fonts),
    images: mergeAssets(base.images, mine.images, theirs.images),
  });
}

function mergeAssets(base: PdfAsset[], mine: PdfAsset[], theirs: PdfAsset[]): PdfAsset[] {
  const byName = (assets: PdfAsset[]) => new Map(assets.map((asset) => [asset.fileName, asset]));
  const [baseByName, mineByName, theirsByName] = [byName(base), byName(mine), byName(theirs)];

  return [...new Set([...mineByName.keys(), ...theirsByName.keys()])]
    .map((name) => {
      const own = mineByName.get(name);
      // An asset missing on one side was either removed there or added on the other one: `base` tells which.
      return isEqual(own?.content, baseByName.get(name)?.content) ? theirsByName.get(name) : own;
    })
    .filter((asset) => asset !== undefined);
}
