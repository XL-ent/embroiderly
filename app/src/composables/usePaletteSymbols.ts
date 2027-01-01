import { Pattern, Symbol, assignFreeSymbols } from "~/lib/pattern/";
import type { PaletteItem } from "~/lib/pattern/";
import { LoggerService } from "~/services/";
import { addSymbolFonts } from "~/utils/font-face.ts";

import { useEditor } from "./useEditor.ts";

/** The bundled symbol font. It is the default one unless the preferred font is imported. */
export const BUNDLED_SYMBOL_FONT = "Ursasoftware";
/** The preferred symbol font. It isn't bundled with the application, so the user has to import it. */
export const PREFERRED_SYMBOL_FONT = "CrossStitch3";

/** Font families are named after the font metadata, so spaces and letter case may differ. */
function normalizeFontName(name: string) {
  return name.replaceAll(/[\s_-]/gu, "").toLowerCase();
}

/** Checks whether the code point is an ASCII digit (0–9). */
function isDigit(codePoint: number) {
  return codePoint >= 0x30 && codePoint <= 0x39;
}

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

  /** Returns the symbol font used when the palette has no symbols yet. */
  async function getDefaultSymbolFont(): Promise<{ group: "system" | "custom"; font: string }> {
    try {
      const { custom } = await files.getFontsList();
      const preferred = custom.find((font) => normalizeFontName(font) === normalizeFontName(PREFERRED_SYMBOL_FONT));
      if (preferred) return { group: "custom", font: preferred };
    } catch (err) {
      LoggerService.error(`Failed to get the list of symbol fonts: ${err}`);
    }
    return { group: "system", font: BUNDLED_SYMBOL_FONT };
  }

  /**
   * Returns the font's symbols that can be given automatically, skipping the space and control characters.
   * Digits are skipped too: Pattern Keeper reads them in the legend as thread numbers. They still can be chosen by hand.
   */
  async function loadSymbolCodes(font: string): Promise<number[]> {
    return Array.from(await files.loadFontCodePoints(font)).filter((cp) => cp > 0x20 && !isDigit(cp));
  }

  /**
   * Gives every palette item without a symbol a unique one from the default font.
   * @param patternBytes The serialized pattern.
   * @returns The serialized pattern with symbols, or the original one if the symbols could not be loaded.
   */
  async function assignSymbols(patternBytes: Uint8Array): Promise<Uint8Array> {
    const { font } = await getDefaultSymbolFont();
    try {
      const data = Pattern.schema.deserialize(patternBytes);
      assignFreeSymbols(data.palette, font, await loadSymbolCodes(font));
      return Pattern.schema.serialize(data);
    } catch (err) {
      LoggerService.error(`Failed to assign symbols from the font "${font}": ${err}`);
      return patternBytes;
    }
  }

  /**
   * Picks the first symbol that no palette item uses yet.
   * It is taken from the font most palette symbols use, so new symbols look like the existing ones.
   */
  async function pickFreeSymbol(items: readonly PaletteItem[]): Promise<Symbol | undefined> {
    const fontUsage = new Map<string, number>();
    for (const pi of items) if (pi.symbol) fontUsage.set(pi.symbol.font, (fontUsage.get(pi.symbol.font) ?? 0) + 1);
    const font = [...fontUsage.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (await getDefaultSymbolFont()).font;

    try {
      const usedCodes = new Set(items.filter((pi) => pi.symbol?.font === font).map((pi) => pi.symbol!.code));
      const code = (await loadSymbolCodes(font)).find((cp) => !usedCodes.has(cp));
      if (code === undefined) return undefined;

      await ensureSymbolFontLoaded(font);
      return new Symbol({ code, font });
    } catch (err) {
      LoggerService.error(`Failed to pick a symbol from the font "${font}": ${err}`);
      return undefined;
    }
  }

  return { ensureSymbolFontLoaded, getDefaultSymbolFont, assignSymbols, pickFreeSymbol };
}
