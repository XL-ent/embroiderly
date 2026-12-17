import { describe, expect, test } from "vitest";

import { pdfFileBaseName, pdfFileName, pdfFolderName } from "./index.ts";

describe("PDF file names", () => {
  test("use the SKU, then the title", () => {
    expect(pdfFileBaseName("SG-01SP001", "Flowers")).toBe("SG-01SP001");
    expect(pdfFileBaseName("  ", "Flowers")).toBe("Flowers");
    expect(pdfFileBaseName("", "")).toBe("pattern");
  });

  test("drop characters Windows doesn't allow", () => {
    expect(pdfFileBaseName("", 'Roses: "red/white"?')).toBe("Roses red white");
    expect(pdfFileBaseName("", "Tulips.")).toBe("Tulips");
  });

  test("add the paper size", () => {
    expect(pdfFileName("SG-01SP001", "a4")).toBe("SG-01SP001-A4.pdf");
    expect(pdfFileName("SG-01SP001", "us-letter")).toBe("SG-01SP001-US_Letter.pdf");
    expect(pdfFileName("SG-01SP001", "fit")).toBe("SG-01SP001-Full_Chart_for_Pattern_Keeper.pdf");
  });

  test("name the folder by the SKU and the title", () => {
    expect(pdfFolderName("SG04-H2", "Flower Garden")).toBe("SG04-H2 Flower Garden");
    expect(pdfFolderName("SG04-H2", "SG04-H2 Flower Garden")).toBe("SG04-H2 Flower Garden");
    expect(pdfFolderName("SG04-H2", "")).toBe("SG04-H2");
    expect(pdfFolderName("", "Flower: Garden")).toBe("Flower Garden");
    expect(pdfFolderName("", "")).toBe("pattern");
  });
});
