import { describe, expect, test } from "vitest";

import { PatternPdf, PdfAsset } from "~/lib/pattern/";

import { mergePatternPdf } from "./index.ts";

function createPdf(template: string, files: Record<string, number>) {
  return new PatternPdf({
    template,
    files: Object.entries(files).map(
      ([fileName, content]) => new PdfAsset({ fileName, content: new Uint8Array([content]) }),
    ),
  });
}

function filesOf(pdf: PatternPdf) {
  return Object.fromEntries(pdf.files.map((file) => [file.fileName, file.content[0]]));
}

describe("mergePatternPdf", () => {
  const base = createPdf("base", { settings: 1, meta: 1 });

  test("keeps changes of both sides", () => {
    const merged = mergePatternPdf(
      base,
      createPdf("mine", { settings: 2, meta: 1 }),
      createPdf("base", { settings: 1, meta: 3 }),
    );
    expect(merged.template).toBe("mine");
    expect(filesOf(merged)).toEqual({ settings: 2, meta: 3 });
  });

  test("prefers own changes", () => {
    const merged = mergePatternPdf(base, createPdf("mine", { settings: 2 }), createPdf("theirs", { settings: 3 }));
    expect(merged.template).toBe("mine");
    expect(filesOf(merged)).toEqual({ settings: 2 });
  });

  test("adds and removes files", () => {
    const merged = mergePatternPdf(
      base,
      createPdf("base", { meta: 1, mine: 4 }),
      createPdf("base", { settings: 1, theirs: 5 }),
    );
    expect(filesOf(merged)).toEqual({ mine: 4, theirs: 5 });
  });
});
