import { Symbol } from "~/lib/pattern/";
import type { PaletteItem } from "~/lib/pattern/";
import { LoggerService } from "~/services/";
import { addSymbolFonts } from "~/utils/font-face.ts";

import { useEditor } from "./useEditor.ts";

/** The symbol font used for new colors when the palette has no symbols yet. */
export const DEFAULT_SYMBOL_FONT = "Ursasoftware";

/** Helpers to give palette items symbols. */
export function usePaletteSymbols() {
  const { files } = useEditor();

  /** Loads a symbol font into the document if it is not loaded yet, so its symbols can be rendered. */
  async function ensureSymbolFontLoaded(font: string) {
    for (const fontFace of document.fonts) {
      if (fontFace.family.replaceAll('"', "") === font) return;
    }
    // @ts-expect-error The `FontFace` constructor do accept `TypedArray`s.
    const fontFace = new FontFace(font, await files.loadFontContent(font));
    addSymbolFonts(await fontFace.load());
  }

  /**
   * Picks the first symbol that no palette item uses yet.
   * It is taken from the font most palette symbols use, so new symbols look like the existing ones.
   */
  async function pickFreeSymbol(items: readonly PaletteItem[]): Promise<Symbol | undefined> {
    const fontUsage = new Map<string, number>();
    for (const pi of items) if (pi.symbol) fontUsage.set(pi.symbol.font, (fontUsage.get(pi.symbol.font) ?? 0) + 1);
    const font = [...fontUsage.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? DEFAULT_SYMBOL_FONT;

    try {
      const usedCodes = new Set(items.filter((pi) => pi.symbol?.font === font).map((pi) => pi.symbol!.code));
      // Skip the space and control characters.
      const code = Array.from(await files.loadFontCodePoints(font)).find((cp) => cp > 0x20 && !usedCodes.has(cp));
      if (code === undefined) return undefined;

      await ensureSymbolFontLoaded(font);
      return new Symbol({ code, font });
    } catch (err) {
      LoggerService.error(`Failed to pick a symbol from the font "${font}": ${err}`);
      return undefined;
    }
  }

  return { ensureSymbolFontLoaded, pickFreeSymbol };
}
