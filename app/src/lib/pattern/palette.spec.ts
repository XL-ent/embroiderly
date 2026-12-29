import { describe, expect, test } from "vitest";

import {
  PaletteOrder,
  orderPaletteItems,
  Blend,
  BrandPaletteItem,
  Palette,
  PaletteItem,
  PaletteSettings,
  SetThreadData,
  UpdatedPaletteItemData,
  assignFreeSymbols,
  stepPaletteItem,
} from "./palette.ts";

describe("Palette", () => {
  const PALETTE_ITEMS = {
    BLACK: { brand: "DMC", number: "310", name: "Black", color: "2C3225", blends: null, symbol: null }, // prettier-ignore
    GARNET: { brand: "DMC", number: "816", name: "Garnet", color: "973E3B", blends: null, symbol: null }, // prettier-ignore
    LAVENDER: { brand: "DMC", number: "327", name: "Lavender-VY DK", color: "7A5577", blends: null, symbol: null }, // prettier-ignore
    WHITE: { brand: "DMC", number: "blanc", name: "White", color: "FFFFFF", blends: null, symbol: null }, // prettier-ignore
  };

  test("returns items in visual order", () => {
    const palette = new Palette({
      items: [PALETTE_ITEMS.BLACK, PALETTE_ITEMS.GARNET, PALETTE_ITEMS.LAVENDER],
      positions: [1, 2, 0],
    });

    const visualOrder = palette.itemsInVisualOrder;
    expect(visualOrder.length).toBe(3);
    expect(visualOrder[0]!.number).toBe("816");
    expect(visualOrder[1]!.number).toBe("327");
    expect(visualOrder[2]!.number).toBe("310");
  });

  test("pushes item to the end", () => {
    const palette = new Palette({
      items: [PALETTE_ITEMS.BLACK, PALETTE_ITEMS.GARNET],
      positions: [0, 1],
    });

    const newItem = new PaletteItem(palette.length, PALETTE_ITEMS.LAVENDER);
    const index = palette.push(newItem);

    expect(index).toBe(2);
    expect(palette.length).toBe(3);
    expect(palette.items[2]).toBe(newItem);
    expect(palette.positions).toEqual([0, 1, 2]);
  });

  test("inserts item at specific index and updates positions", () => {
    const palette = new Palette({
      items: [PALETTE_ITEMS.BLACK, PALETTE_ITEMS.GARNET, PALETTE_ITEMS.LAVENDER],
      positions: [0, 1, 2],
    });

    const newItem = new PaletteItem(1, PALETTE_ITEMS.WHITE);
    palette.insert(1, newItem);

    expect(palette.length).toBe(4);
    expect(palette.items[1]).toBe(newItem);
    expect(palette.positions).toEqual([0, 1, 2, 3]);

    const visualOrder = palette.itemsInVisualOrder;
    expect(visualOrder[0]!.number).toBe("310");
    expect(visualOrder[1]!.number).toBe("blanc");
    expect(visualOrder[2]!.number).toBe("816");
    expect(visualOrder[3]!.number).toBe("327");
  });

  test("insert item at beginning updates all positions", () => {
    const palette = new Palette({
      items: [PALETTE_ITEMS.BLACK, PALETTE_ITEMS.GARNET],
      positions: [0, 1],
    });

    const newItem = new PaletteItem(0, PALETTE_ITEMS.WHITE);
    palette.insert(0, newItem);

    expect(palette.length).toBe(3);
    expect(palette.items[0]).toBe(newItem);
    expect(palette.positions).toEqual([0, 1, 2]);
  });

  test("removes item and updates positions", () => {
    const palette = new Palette({
      items: [PALETTE_ITEMS.BLACK, PALETTE_ITEMS.GARNET, PALETTE_ITEMS.LAVENDER],
      positions: [0, 1, 2],
    });

    const removed = palette.remove(1);
    expect(removed?.number).toBe("816");

    expect(palette.length).toBe(2);

    expect(palette.positions).toEqual([0, 1]);
    expect(palette.items[0]!.number).toBe("310");
    expect(palette.items[1]!.number).toBe("327");
  });

  test("removes with reordered positions", () => {
    const palette = new Palette({
      items: [PALETTE_ITEMS.BLACK, PALETTE_ITEMS.GARNET, PALETTE_ITEMS.LAVENDER, PALETTE_ITEMS.WHITE],
      positions: [2, 0, 3, 1],
    });

    const removed = palette.remove(1);
    expect(removed?.number).toBe("816");

    expect(palette.length).toBe(3);
    expect(palette.positions).toEqual([1, 0, 2]);

    const visualOrder = palette.itemsInVisualOrder;
    expect(visualOrder[0]!.number).toBe("327");
    expect(visualOrder[1]!.number).toBe("310");
    expect(visualOrder[2]!.number).toBe("blanc");
  });

  test("returns undefined when removing item at invalid index", () => {
    const palette = new Palette({
      items: [PALETTE_ITEMS.BLACK],
      positions: [0],
    });

    expect(palette.remove(-1)).toBeUndefined();
    expect(palette.remove(5)).toBeUndefined();
    expect(palette.length).toBe(1);
  });

  test("positions setter updates visual order", () => {
    const palette = new Palette({
      items: [PALETTE_ITEMS.BLACK, PALETTE_ITEMS.GARNET, PALETTE_ITEMS.LAVENDER],
      positions: [0, 1, 2],
    });

    palette.positions = [2, 1, 0];
    expect(palette.positions).toEqual([2, 1, 0]);

    const visualOrder = palette.itemsInVisualOrder;
    expect(visualOrder[0]!.number).toBe("327");
    expect(visualOrder[1]!.number).toBe("816");
    expect(visualOrder[2]!.number).toBe("310");
  });
});

describe("PaletteItem", () => {
  const PALETTE = [
    { brand: "", number: "", name: "", color: "000000" },
    { brand: "DMC", number: "310", name: "Black", color: "2C3225" },
    { brand: "DMC", number: "327", name: "Lavender-VY DK", color: "7A5577" },
    { brand: "DMC", number: "816", name: "Garnet", color: "973E3B" },
    { brand: "DMC", number: "938", name: "Coffee Brown-UL DK", color: "50442B" },
    { brand: "", number: "", name: "", color: "FFFFFF" },
    { brand: "DMC", number: "307", name: "Lemon", color: "F6E311" },
    { brand: "DMC", number: "809", name: "Delft Blue", color: "91B1DB" },
    { brand: "DMC", number: "3823", name: "Yellow-UL Pale", color: "ECEDC5" },
    { brand: "DMC", number: "3708", name: "Melon-LT", color: "F5A7B6" },
    { brand: "Anchor", number: "9159", name: "Glacier Blue", color: "B2D8E5" },
    { brand: "Madeira", number: "0705", name: "Plum-DK", color: "901b6b" },
    {
      brand: "Blends",
      number: "",
      name: "",
      color: "A382AE",
      blends: [
        { brand: "Anchor", number: "9159" },
        { brand: "Madeira", number: "0705" },
      ].map((data) => new Blend(data)),
    },
  ].map((data, index) => new PaletteItem(index, { blends: null, symbol: null, ...data }));

  describe("titles", () => {
    test("empty", () => {
      const options = new PaletteSettings({
        colorOnly: true,
        showColorBrands: false,
        showColorNumbers: false,
        showColorNames: false,
      });
      for (const palitem of PALETTE) expect(palitem.getTitle(options)).toBe("");
    });

    test("brand only", () => {
      const options = new PaletteSettings({
        colorOnly: false,
        showColorBrands: true,
        showColorNumbers: false,
        showColorNames: false,
      });
      expect(PALETTE[9].getTitle(options)).toBe("DMC");
      expect(PALETTE[10].getTitle(options)).toBe("Anchor");
      expect(PALETTE[11].getTitle(options)).toBe("Madeira");
      expect(PALETTE[12].getTitle(options)).toBe("Blends: Anchor, Madeira");
    });

    test("number only", () => {
      const options = new PaletteSettings({
        colorOnly: false,
        showColorBrands: false,
        showColorNumbers: true,
        showColorNames: false,
      });
      expect(PALETTE[9].getTitle(options)).toBe("3708");
      expect(PALETTE[10].getTitle(options)).toBe("9159");
      expect(PALETTE[11].getTitle(options)).toBe("0705");
      expect(PALETTE[12].getTitle(options)).toBe("9159, 0705");
    });

    test("name only", () => {
      const options = new PaletteSettings({
        colorOnly: false,
        showColorBrands: false,
        showColorNumbers: false,
        showColorNames: true,
      });
      expect(PALETTE[9].getTitle(options)).toBe("Melon-LT");
      expect(PALETTE[10].getTitle(options)).toBe("Glacier Blue");
      expect(PALETTE[11].getTitle(options)).toBe("Plum-DK");
      expect(PALETTE[12].getTitle(options)).toBe("");
    });

    test("brand and number", () => {
      const options = new PaletteSettings({
        colorOnly: false,
        showColorBrands: true,
        showColorNumbers: true,
        showColorNames: false,
      });
      expect(PALETTE[9].getTitle(options)).toBe("DMC 3708");
      expect(PALETTE[10].getTitle(options)).toBe("Anchor 9159");
      expect(PALETTE[11].getTitle(options)).toBe("Madeira 0705");
      expect(PALETTE[12].getTitle(options)).toBe("Blends: Anchor 9159, Madeira 0705");
    });

    test("brand and name", () => {
      const options = new PaletteSettings({
        colorOnly: false,
        showColorBrands: true,
        showColorNumbers: false,
        showColorNames: true,
      });
      expect(PALETTE[9].getTitle(options)).toBe("DMC, Melon-LT");
      expect(PALETTE[10].getTitle(options)).toBe("Anchor, Glacier Blue");
      expect(PALETTE[11].getTitle(options)).toBe("Madeira, Plum-DK");
      expect(PALETTE[12].getTitle(options)).toBe("Blends: Anchor, Madeira");
    });

    test("number and name", () => {
      const options = new PaletteSettings({
        colorOnly: false,
        showColorBrands: false,
        showColorNumbers: true,
        showColorNames: true,
      });
      expect(PALETTE[9].getTitle(options)).toBe("3708, Melon-LT");
      expect(PALETTE[10].getTitle(options)).toBe("9159, Glacier Blue");
      expect(PALETTE[11].getTitle(options)).toBe("0705, Plum-DK");
      expect(PALETTE[12].getTitle(options)).toBe("9159, 0705");
    });
  });
});

describe("Blend", () => {
  const BLENDS = [
    { brand: "Anchor", number: "9159" },
    { brand: "Madeira", number: "0705" },
  ].map((data) => new Blend(data));

  describe("titles", () => {
    test("empty", () => {
      const options = new PaletteSettings({
        colorOnly: false,
        showColorBrands: false,
        showColorNumbers: false,
        showColorNames: false,
      });
      for (const blend of BLENDS) expect(blend.getTitle(options)).toBe("");
    });

    test("brand only", () => {
      const options = new PaletteSettings({
        colorOnly: false,
        showColorBrands: true,
        showColorNumbers: false,
        showColorNames: false,
      });
      expect(BLENDS[0].getTitle(options)).toBe("Anchor");
      expect(BLENDS[1].getTitle(options)).toBe("Madeira");
    });

    test("number only", () => {
      const options = new PaletteSettings({
        colorOnly: false,
        showColorBrands: false,
        showColorNumbers: true,
        showColorNames: false,
      });
      expect(BLENDS[0].getTitle(options)).toBe("9159");
      expect(BLENDS[1].getTitle(options)).toBe("0705");
    });

    test("brand and number", () => {
      const options = new PaletteSettings({
        colorOnly: false,
        showColorBrands: true,
        showColorNumbers: true,
        showColorNames: false,
      });
      expect(BLENDS[0].getTitle(options)).toBe("Anchor 9159");
      expect(BLENDS[1].getTitle(options)).toBe("Madeira 0705");
    });
  });
});

describe("Palette.set", () => {
  const BLACK = { brand: "DMC", number: "310", name: "Black", color: "2C3225", blends: null, symbol: null };
  const GARNET = { brand: "DMC", number: "816", name: "Garnet", color: "973E3B", blends: null, symbol: null };
  const WHITE = { brand: "DMC", number: "blanc", name: "White", color: "FFFFFF", blends: null, symbol: null };

  test("replaces item and keeps visual positions", () => {
    const palette = new Palette({ items: [BLACK, GARNET], positions: [1, 0] });

    palette.set(0, new PaletteItem(0, WHITE));

    expect(palette.length).toBe(2);
    expect(palette.get(0)!.number).toBe("blanc");
    expect(palette.get(0)!.hex).toBe("#FFFFFF");
    expect(palette.positions).toEqual([1, 0]);
  });

  test("ignores invalid index", () => {
    const palette = new Palette({ items: [BLACK], positions: [0] });

    palette.set(5, new PaletteItem(5, WHITE));

    expect(palette.length).toBe(1);
    expect(palette.get(0)!.number).toBe("310");
  });
});

describe("SetThreadData", () => {
  test("serializes palette index and catalog thread", () => {
    const thread = new BrandPaletteItem(0, {
      brand: "DMC",
      number: "3825",
      name: "Pumpkin-Pale",
      color: "F5BA82",
      blends: null,
    });

    const bytes = SetThreadData.serialize({ palindex: 3, thread });
    const decoded = SetThreadData.schema.deserialize(bytes);

    expect(decoded).toEqual({
      palindex: 3,
      thread: { brand: "DMC", number: "3825", name: "Pumpkin-Pale", color: "F5BA82", blends: null },
    });
  });
});

describe("UpdatedPaletteItemData", () => {
  test("deserializes the replaced palette item", () => {
    const bytes = UpdatedPaletteItemData.schema.serialize({
      palindex: 2,
      palitem: { brand: "DMC", number: "3825", name: "Pumpkin-Pale", color: "F5BA82", blends: null, symbol: null },
    });

    const { palindex, palitem } = UpdatedPaletteItemData.deserialize(bytes);

    expect(palindex).toBe(2);
    expect(palitem).toBeInstanceOf(PaletteItem);
    expect(palitem.index).toBe(2);
    expect(palitem.number).toBe("3825");
    expect(palitem.hex).toBe("#F5BA82");
  });
});

describe("assignFreeSymbols", () => {
  const FONT = "CrossStitch3";
  const item = (number: string, symbol: { code: number; font: string } | null = null) => ({
    brand: "DMC",
    number,
    name: "",
    color: "000000",
    blends: null,
    symbol,
  });
  const palette = (items: ReturnType<typeof item>[], positions = items.map((_, i) => i)) => ({
    items,
    positions,
    settings: new PaletteSettings(),
  });

  test("gives unique symbols in the visual order", () => {
    const data = palette([item("1"), item("2"), item("3")], [2, 0, 1]);
    assignFreeSymbols(data, FONT, [65, 66, 67, 68]);
    expect(data.items.map((pi) => pi.symbol)).toEqual([
      { code: 66, font: FONT },
      { code: 67, font: FONT },
      { code: 65, font: FONT },
    ]);
  });

  test("keeps existing symbols and doesn't repeat them", () => {
    const existing = { code: 65, font: FONT };
    const data = palette([item("1"), item("2", existing)]);
    assignFreeSymbols(data, FONT, [65, 66]);
    expect(data.items.map((pi) => pi.symbol?.code)).toEqual([66, 65]);
  });

  test("leaves items without symbols when the font runs out of them", () => {
    const data = palette([item("1"), item("2")]);
    assignFreeSymbols(data, FONT, [65]);
    expect(data.items[1]!.symbol).toBeNull();
  });
});

describe("orderPaletteItems", () => {
  const item = (index: number, number: string, color: string, brand = "DMC") =>
    new PaletteItem(index, { brand, number, name: "", color, blends: null, symbol: null });
  const items = [
    item(0, "666", "E31D42"),
    item(1, "B5200", "FFFFFF"),
    item(2, "3799", "424242"),
    item(3, "310", "000000"),
    item(4, "1", "A08070", "Anchor"),
    item(5, "3371", "1E1108"),
  ];
  const numbers = (order: PaletteOrder) => orderPaletteItems(items, order).map((pi) => pi.number);

  test("keeps the custom order", () => {
    expect(numbers(PaletteOrder.Custom)).toEqual(["666", "B5200", "3799", "310", "1", "3371"]);
  });

  test("orders by brand and number", () => {
    expect(numbers(PaletteOrder.Number)).toEqual(["1", "310", "666", "3371", "3799", "B5200"]);
  });

  test("orders from muted to vivid colors, near-black colors are muted", () => {
    const sorted = numbers(PaletteOrder.Saturation);
    expect(sorted.slice(0, 3).sort()).toEqual(["310", "3799", "B5200"]);
    expect(sorted.slice(3)).toEqual(["3371", "1", "666"]);
  });

  test("orders as in a rainbow, from dark to light, grays are the last", () => {
    const rainbow = [
      item(0, "310", "000000"),
      item(1, "796", "11416D"),
      item(2, "3341", "FC90A2"),
      item(3, "699", "056517"),
      item(4, "444", "FFD600"),
      item(5, "B5200", "FFFFFF"),
      item(6, "3843", "14AAD0"),
      item(7, "550", "5C184E"),
      item(8, "498", "A7132B"),
      item(9, "970", "F78B13"),
      item(10, "703", "7BB547"),
      item(11, "666", "E31D42"),
      item(12, "809", "94A8C6"),
    ];
    const numbers = orderPaletteItems(rainbow, PaletteOrder.Hue).map((pi) => pi.number);
    // prettier-ignore
    expect(numbers).toEqual([
      "498", "666", "3341", "970", "444", "699", "703", "3843", "796", "809", "550", "310", "B5200",
    ]);
  });

  test("doesn't modify the source", () => {
    orderPaletteItems(items, PaletteOrder.Number);
    expect(items.map((pi) => pi.index)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test("steps through the shown order and around its ends", () => {
    const ordered = orderPaletteItems(items, PaletteOrder.Number);
    const step = (number: string, direction: 1 | -1) =>
      stepPaletteItem(
        ordered,
        items.find((pi) => pi.number === number)!,
        direction,
      )?.number;
    expect(step("310", 1)).toBe("666");
    expect(step("310", -1)).toBe("1");
    expect(step("B5200", 1)).toBe("1");
    expect(step("1", -1)).toBe("B5200");
    expect(stepPaletteItem(ordered, undefined, 1)).toBe(ordered[0]);
    expect(stepPaletteItem([], undefined, 1)).toBeUndefined();
  });
});
