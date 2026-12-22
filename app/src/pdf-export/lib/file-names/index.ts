import type { PdfPaper } from "../settings/";

/** The part of the file name that tells the paper size, as in the shop's files (e.g. `SG-01SP001-US_Letter.pdf`). */
export const PDF_PAPER_FILE_SUFFIXES: Readonly<Record<PdfPaper, string>> = Object.freeze({
  a4: "A4",
  "us-letter": "US_Letter",
  // The one-page file is the one for Pattern Keeper.
  fit: "Full_Chart_for_Pattern_Keeper",
});

/** Characters Windows doesn't allow in file names, and control characters. */
// oxlint-disable-next-line no-control-regex
const FORBIDDEN_CHARACTERS = /[<>:"/\\|?*\u0000-\u001F]+/gu;

/** Makes a text safe for a Windows file or folder name. */
export function sanitizeFileName(text: string) {
  return text
    .replaceAll(FORBIDDEN_CHARACTERS, " ")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .replaceAll(/[. ]+$/gu, "");
}

/** Makes a file name base from the SKU, falling back to the pattern title. */
export function pdfFileBaseName(sku: string, title: string) {
  return sanitizeFileName(sku) || sanitizeFileName(title) || "pattern";
}

/**
 * The name of the folder for all the PDF files of a pattern: `<SKU> <title>`.
 * The title alone when it already starts with the SKU; whichever is there when the other is empty.
 */
export function pdfFolderName(sku: string, title: string) {
  const cleanSku = sanitizeFileName(sku);
  const cleanTitle = sanitizeFileName(title);
  if (!cleanSku) return cleanTitle || "pattern";
  if (!cleanTitle || cleanTitle.toLowerCase() === cleanSku.toLowerCase()) return cleanSku;
  if (cleanTitle.toLowerCase().startsWith(cleanSku.toLowerCase())) return cleanTitle;
  return `${cleanSku} ${cleanTitle}`;
}

/** The name of the PDF file for the paper size: `<SKU or title>-<paper>.pdf`. */
export function pdfFileName(base: string, paper: PdfPaper) {
  return `${base}-${PDF_PAPER_FILE_SUFFIXES[paper]}.pdf`;
}
