import { describe, expect, test } from "vitest";

import { BrandPaletteItem, PaletteItem } from "~/lib/pattern/";

import { correctColors, createColorCorrection } from "./index.ts";
import type { ColorCorrection } from "./index.ts";

const thread = (number: string, color: string) =>
  new BrandPaletteItem(0, { brand: "DMC", number, name: "", color, blends: null });
const item = (number: string, color: string) =>
  new PaletteItem(0, { brand: "DMC", number, name: "", color, blends: null, symbol: null });

const palette = [item("dark-red", "800000"), item("red", "C04040"), item("gray", "808080"), item("green", "208020")];
const catalog = [
  thread("dark-red", "800000"),
  thread("light-gray", "B0B0B0"),
  thread("pink", "E06060"),
  thread("dark-green", "104010"),
  thread("light-green", "60C060"),
  thread("lime", "A0F0A0"),
];

function correct(options: Partial<ColorCorrection>, usage = [10, 10, 10, 0]) {
  const threads = correctColors(new Map(usage.entries()), palette, catalog, { ...createColorCorrection(), ...options });
  return Object.fromEntries([...threads].map(([palindex, { number }]) => [palette[palindex]!.number, number]));
}

describe("correctColors", () => {
  test("changes nothing by default", () => {
    expect(correct({})).toEqual({});
    expect(correct({ target: palette[3], strength: 0 })).toEqual({});
  });

  test("brightness finds other threads for the used colors", () => {
    expect(correct({ brightness: 0.38 }, [0, 10, 10, 0])).toEqual({ red: "pink", gray: "light-gray" });
  });

  test("colors which are already as they should be keep their threads", () => {
    expect(correct({ saturation: -1 })).not.toHaveProperty("gray");
  });

  test("recolors to the chosen thread, keeping light and shadow", () => {
    const threads = correct({ target: palette[3], shades: 3 }, [10, 20, 0, 0]);
    expect(threads["dark-red"]).not.toBe(threads["red"]);
    expect(["green", "dark-green", "light-green"]).toEqual(expect.arrayContaining(Object.values(threads)));
  });

  test("uses only the chosen thread for one shade or without shading", () => {
    const green = { "dark-red": "green", red: "green", gray: "green" };
    expect(correct({ target: palette[3], shades: 1 })).toEqual(green);
    expect(correct({ target: palette[3], shading: 0 })).toEqual(green);
  });

  test("can use only the threads of the palette", () => {
    const threads = correct({ target: palette[3], paletteOnly: true });
    expect(Object.values(threads).every((number) => palette.some((p) => p.number === number))).toBe(true);
    expect(correct({ brightness: 0.38, paletteOnly: true }, [0, 10, 10, 0])).toEqual({});
  });

  test("the chosen thread may be missing from the palette", () => {
    expect(correct({ target: thread("other", "0000FF"), shades: 1, paletteOnly: true })).toEqual({
      "dark-red": "other",
      red: "other",
      gray: "other",
    });
  });
});
