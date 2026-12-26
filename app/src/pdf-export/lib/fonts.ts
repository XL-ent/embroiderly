import { PdfAsset } from "~/lib/pattern/";

/** Text fonts bundled within the app, which the templates use. */
const TEXT_FONTS = [
  "FixelVariable.ttf",
  "FixelVariableItalic.ttf",
  // A monospaced font (metrically compatible with Courier New) for the legend, as in Pattern Maker's charts:
  // Pattern Keeper reads thread numbers from the legend by the columns of this layout.
  "LiberationMono-Regular.ttf",
  "LiberationMono-Bold.ttf",
];

/** Loads the fonts of the templates and the symbol fonts of the pattern, which the user has uploaded into the app. */
export async function loadPdfFonts(
  symbolFonts: string[],
  loadSymbolFont: (name: string) => Promise<Uint8Array>,
): Promise<{ fonts: PdfAsset[]; failed: { name: string; reason: unknown }[] }> {
  const requests = [
    ...TEXT_FONTS.map((fileName) => ({
      name: fileName,
      fileName,
      load: async () => new Uint8Array(await (await fetch(`/fonts/${fileName}`)).arrayBuffer()),
    })),
    ...symbolFonts.map((name) => ({ name, fileName: `${name}.ttf`, load: () => loadSymbolFont(name) })),
  ];

  const results = await Promise.allSettled(
    requests.map(async ({ fileName, load }) => new PdfAsset({ fileName, content: await load() })),
  );
  const fonts: PdfAsset[] = [];
  const failed: { name: string; reason: unknown }[] = [];
  for (const [index, result] of results.entries()) {
    if (result.status === "fulfilled") fonts.push(result.value);
    else failed.push({ name: requests[index]!.name, reason: result.reason });
  }
  return { fonts, failed };
}
