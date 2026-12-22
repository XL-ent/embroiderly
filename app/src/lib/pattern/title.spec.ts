import { describe, expect, test } from "vitest";

import { isStandInTitle, ownPatternTitle, stripPatternExtension } from "./title.ts";

describe("pattern titles", () => {
  test("the default title is not the pattern's own", () => {
    expect(ownPatternTitle("Untitled")).toBe("");
    expect(ownPatternTitle(undefined)).toBe("");
    expect(ownPatternTitle(" Piggies ")).toBe("Piggies");
  });

  test("a tab with the default title or a file name takes the name of the saved file", () => {
    expect(isStandInTitle("Untitled")).toBe(true);
    expect(isStandInTitle("Piggies.xsd")).toBe(true);
    expect(isStandInTitle("Piggies")).toBe(false);
  });

  test("strips only the extensions of pattern files", () => {
    expect(stripPatternExtension("SG-01.v2.embproj")).toBe("SG-01.v2");
    expect(stripPatternExtension("SG-01.v2")).toBe("SG-01.v2");
  });
});
