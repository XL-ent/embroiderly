import { PaletteItem } from "~/lib/pattern/";
import type { Pattern } from "~/lib/pattern/";
import { usePatternStore } from "~/stores/usePatternStore.ts";

import { usePaletteSymbols } from "./usePaletteSymbols.ts";

/** Brings colors of one pattern into the palette of the active pattern. */
export function usePaletteTransfer() {
  const patternStore = usePatternStore();
  const { pickFreeSymbol } = usePaletteSymbols();

  /**
   * Returns the index of the active pattern's palette item with the brand and number of `source`.
   * If there is no such color, it is added: with the source symbol if it's free in the target palette, otherwise with a free one.
   *
   * @returns The palette index or `undefined` if the color could not be added.
   */
  async function ensurePaletteItem(source: PaletteItem): Promise<number | undefined> {
    const target: Pattern = patternStore.pattern;
    if (target.isNil) return undefined;

    const findInTarget = () =>
      target.palette.items.findIndex((pi) => pi.brand === source.brand && pi.number === source.number);

    const palindex = findInTarget();
    if (palindex !== -1) return palindex;

    const symbolIsUsed =
      source.symbol !== undefined &&
      target.palette.items.some(
        (pi) => pi.symbol?.font === source.symbol!.font && pi.symbol?.code === source.symbol!.code,
      );
    const symbol = source.symbol && !symbolIsUsed ? source.symbol : await pickFreeSymbol(target.palette.items);

    await patternStore.addPaletteItem(
      new PaletteItem(target.palette.length, {
        brand: source.brand,
        number: source.number,
        name: source.name,
        color: source.hex.slice(1),
        blends: source.blends ?? null,
        symbol: symbol ? { code: symbol.code, font: symbol.font } : null,
      }),
    );
    const added = findInTarget();
    return added === -1 ? undefined : added;
  }

  return { ensurePaletteItem };
}
