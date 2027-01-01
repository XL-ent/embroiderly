import { beforeEach, describe, expect, test, vi } from "vitest";

import { PaletteItem, Pattern } from "~/lib/pattern/";

import { usePaletteSymbols } from "./usePaletteSymbols.ts";

const files = vi.hoisted(() => ({
  getFontsList: vi.fn<() => Promise<{ system: string[]; custom: string[] }>>(),
  loadFontCodePoints: vi.fn<() => Promise<Uint32Array>>(),
  loadFontContent: vi.fn<() => Promise<Uint8Array>>(),
}));
vi.mock("./useEditor.ts", () => ({ useEditor: () => ({ files }) }));
vi.mock("~/services/", () => ({ LoggerService: { error: vi.fn<(message: string) => void>() } }));

const FONT = "CrossStitch3";
/** `/`, all digits, `:` and `A`. */
const CODES = [0x2f, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x41];

const itemData = (number: string, code?: number) => ({
  brand: "DMC",
  number,
  name: "",
  color: "000000",
  blends: null,
  symbol: code === undefined ? null : { code, font: FONT },
});

beforeEach(() => {
  files.getFontsList.mockResolvedValue({ system: [], custom: [FONT] });
  files.loadFontCodePoints.mockResolvedValue(new Uint32Array(CODES));
  vi.stubGlobal("document", { fonts: [{ family: FONT }] });
});

describe("usePaletteSymbols", () => {
  test("assigns no digits and keeps the ones already assigned", async () => {
    const items = [itemData("605"), itemData("666", 0x31), itemData("310"), itemData("321"), itemData("322")];
    const data = { palette: { items, positions: [0, 1, 2, 3, 4] } };
    vi.spyOn(Pattern.schema, "deserialize").mockReturnValue(data as never);
    const serialize = vi.spyOn(Pattern.schema, "serialize").mockReturnValue(new Uint8Array());

    await usePaletteSymbols().assignSymbols(new Uint8Array());

    expect(serialize).toHaveBeenCalledOnce();
    // The font has only three other symbols, so the last item is left without a symbol rather than given a digit.
    expect(items.map((item) => item.symbol?.code)).toEqual([0x2f, 0x31, 0x3a, 0x41, undefined]);
  });

  test("picks no digit for a new color", async () => {
    const symbol = await usePaletteSymbols().pickFreeSymbol([new PaletteItem(0, itemData("605", 0x2f))]);
    expect(symbol?.code).toBe(0x3a);
  });
});
