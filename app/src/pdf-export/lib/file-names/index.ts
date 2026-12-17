import type { PdfPaper } from "../settings/";

/** The part of the file name that tells the paper size, as in the shop's files (e.g. `SG-01SP001-US_Letter.pdf`). */
export const PDF_PAPER_FILE_SUFFIXES: Readonly<Record<PdfPaper, string>> = Object.freeze({
  a4: "A4",
  "us-letter": "US_Letter",
  fit: "Full_Size",
});

/** Characters Windows doesn't allow in file names, and control characters. */
// oxlint-disable-next-line no-control-regex
const FORBIDDEN_CHARACTERS = /[<>:"/\\|?*\u0000-\u001F]+/gu;

/** Makes a file name base from the SKU, falling back to the pattern title. */
export function pdfFileBaseName(sku: string, title: string) {
  for (const candidate of [sku, title]) {
    const name = candidate
      .replaceAll(FORBIDDEN_CHARACTERS, " ")
      .replaceAll(/\s+/gu, " ")
      .trim()
      .replaceAll(/[. ]+$/gu, "");
    if (name) return name;
  }
  return "pattern";
}

/** The name of the PDF file for the paper size: `<SKU or title>-<paper>.pdf`. */
export function pdfFileName(base: string, paper: PdfPaper) {
  return `${base}-${PDF_PAPER_FILE_SUFFIXES[paper]}.pdf`;
}
