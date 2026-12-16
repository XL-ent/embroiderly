import { describe, expect, test } from "vitest";

import { Layer, Layers } from "./layers.ts";
import { PaletteItem, PaletteSettings } from "./palette.ts";
import { Pattern, PatternEvent } from "./pattern.ts";
import { FullStitch, FullStitchKind, PartStitch, PartStitchDirection, PartStitchKind } from "./stitches.ts";

function full(x: number, y: number, palindex: number, kind = FullStitchKind.Full) {
  return { x, y, palindex, kind };
}

function part(x: number, y: number, palindex: number, kind: PartStitchKind, direction: PartStitchDirection) {
  return { x, y, palindex, kind, direction };
}

function createPattern(layers: Layer[], positions?: number[]) {
  const items = new Layers(layers);
  items.positions = positions ?? layers.map((_, i) => i);
  return new Pattern({ layers: items });
}

describe("Pattern.findStitchAt", () => {
  test("finds a full stitch anywhere within its cell", () => {
    const pattern = createPattern([new Layer(0, { fullstitches: [full(2, 3, 5)] })]);

    for (const [x, y] of [
      [2.1, 3.1],
      [2.9, 3.9],
      [2.5, 3.2],
    ] as const) {
      const stitch = pattern.findStitchAt(x, y);
      expect(stitch).toBeInstanceOf(FullStitch);
      expect(stitch?.palindex).toBe(5);
    }
  });

  test("finds the new color after a stitch is replaced", () => {
    // Replacing a stitch removes the old one and adds the new one at the same position.
    const pattern = createPattern([
      new Layer(0, {
        fullstitches: [full(2, 3, 1)],
        partstitches: [part(4, 1, 1, PartStitchKind.Half, PartStitchDirection.Forward)],
      }),
    ]);

    pattern.removeStitch(0, new FullStitch(full(2, 3, 1)));
    pattern.addStitch(0, new FullStitch(full(2, 3, 5)));
    pattern.removeStitch(0, new PartStitch(part(4, 1, 1, PartStitchKind.Half, PartStitchDirection.Forward)));
    pattern.addStitch(0, new PartStitch(part(4, 1, 5, PartStitchKind.Half, PartStitchDirection.Forward)));

    expect(pattern.findStitchAt(2.5, 3.5)?.palindex).toBe(5);
    expect(pattern.findStitchAt(4.7, 1.2)?.palindex).toBe(5);
    expect(pattern.layers.get(0)!.fullstitches).toHaveLength(1);
    expect(pattern.layers.get(0)!.partstitches).toHaveLength(1);
  });

  test("returns undefined for an empty point", () => {
    const pattern = createPattern([new Layer(0, { fullstitches: [full(2, 3, 5)] })]);
    expect(pattern.findStitchAt(0.3, 0.3)).toBeUndefined();
  });

  test("finds a petite stitch only in its own quarter of the cell", () => {
    const pattern = createPattern([new Layer(0, { fullstitches: [full(1.5, 1, 4, FullStitchKind.Petite)] })]);

    expect(pattern.findStitchAt(1.7, 1.2)?.palindex).toBe(4);
    expect(pattern.findStitchAt(1.2, 1.2)).toBeUndefined();
    expect(pattern.findStitchAt(1.7, 1.7)).toBeUndefined();
  });

  test("finds a half stitch only on the matching diagonal", () => {
    const pattern = createPattern([
      new Layer(0, { partstitches: [part(1, 1, 7, PartStitchKind.Half, PartStitchDirection.Forward)] }),
    ]);

    // Forward direction: top-right or bottom-left half of the cell.
    expect(pattern.findStitchAt(1.7, 1.2)?.palindex).toBe(7);
    expect(pattern.findStitchAt(1.2, 1.7)?.palindex).toBe(7);
    expect(pattern.findStitchAt(1.2, 1.2)).toBeUndefined();
  });

  test("finds a quarter stitch in its own quarter of the cell", () => {
    const pattern = createPattern([
      new Layer(0, { partstitches: [part(0.5, 0.5, 3, PartStitchKind.Quarter, PartStitchDirection.Backward)] }),
    ]);

    const stitch = pattern.findStitchAt(0.7, 0.8);
    expect(stitch).toBeInstanceOf(PartStitch);
    expect(stitch?.palindex).toBe(3);
    expect(pattern.findStitchAt(0.2, 0.2)).toBeUndefined();
  });

  test("prefers a quarter stitch over a full stitch in the same cell", () => {
    const pattern = createPattern([
      new Layer(0, {
        fullstitches: [full(0, 0, 1)],
        partstitches: [part(0.5, 0.5, 2, PartStitchKind.Quarter, PartStitchDirection.Backward)],
      }),
    ]);

    expect(pattern.findStitchAt(0.7, 0.8)?.palindex).toBe(2);
    expect(pattern.findStitchAt(0.2, 0.2)?.palindex).toBe(1);
  });

  test("returns the stitch from the topmost visible layer", () => {
    const pattern = createPattern(
      [new Layer(0, { fullstitches: [full(0, 0, 1)] }), new Layer(1, { fullstitches: [full(0, 0, 2)] })],
      [1, 0],
    );
    expect(pattern.findStitchAt(0.5, 0.5)?.palindex).toBe(2);

    pattern.layers.positions = [0, 1];
    expect(pattern.findStitchAt(0.5, 0.5)?.palindex).toBe(1);
  });

  test("skips hidden layers", () => {
    const pattern = createPattern(
      [
        new Layer(0, { fullstitches: [full(0, 0, 1)] }),
        new Layer(1, { visible: false, fullstitches: [full(0, 0, 2)] }),
      ],
      [1, 0],
    );
    expect(pattern.findStitchAt(0.5, 0.5)?.palindex).toBe(1);
  });

  test("skips hidden stitch types", () => {
    const pattern = createPattern([
      new Layer(0, {
        fullstitches: [full(0, 0, 1)],
        partstitches: [part(0.5, 0.5, 2, PartStitchKind.Quarter, PartStitchDirection.Backward)],
        quarterstitchesVisible: false,
      }),
    ]);
    expect(pattern.findStitchAt(0.7, 0.8)?.palindex).toBe(1);

    pattern.layers.get(0)!.fullstitchesVisible = false;
    expect(pattern.findStitchAt(0.7, 0.8)).toBeUndefined();
  });
});

describe("Pattern palette reindexing", () => {
  const palitem = (number: string) => ({
    brand: "DMC",
    number,
    name: "",
    color: "000000",
    blends: null,
    symbol: null,
  });

  function createPalettePattern() {
    const layers = new Layers([
      new Layer(0, { fullstitches: [full(0, 0, 0), full(1, 0, 1), full(2, 0, 2), full(3, 0, 3)] }),
      new Layer(1, { fullstitches: [full(0, 1, 3)] }),
    ]);
    const palette = {
      items: ["1", "2", "3", "4"].map((number) => palitem(number)),
      positions: [0, 1, 2, 3],
      settings: PaletteSettings.schema.deserialize(PaletteSettings.serialize(new PaletteSettings())),
    };
    return new Pattern({ layers, palette });
  }

  const palindexes = (pattern: Pattern, layer: number) =>
    pattern.layers.get(layer)!.fullstitches.map((s) => [s.x, s.palindex]);

  test("removing colors drops their stitches and shifts the following ones", () => {
    const pattern = createPalettePattern();
    let reindexed = 0;
    pattern.addEventListener(PatternEvent.ReindexPaletteItems, () => reindexed++);

    pattern.removePaletteItems([1, 2]);

    expect(pattern.palette.length).toBe(2);
    expect(palindexes(pattern, 0)).toEqual([
      [0, 0],
      [3, 1],
    ]);
    expect(palindexes(pattern, 1)).toEqual([[0, 1]]);
    expect(reindexed).toBe(1);
  });

  test("inserting a color shifts stitches at and after it", () => {
    const pattern = createPalettePattern();

    pattern.insertPaletteItem(1, new PaletteItem(1, palitem("5")));

    expect(pattern.palette.length).toBe(5);
    expect(palindexes(pattern, 0)).toEqual([
      [0, 0],
      [1, 2],
      [2, 3],
      [3, 4],
    ]);
  });

  test("appending a color changes no stitches and does not re-render", () => {
    const pattern = createPalettePattern();
    let reindexed = 0;
    pattern.addEventListener(PatternEvent.ReindexPaletteItems, () => reindexed++);

    pattern.insertPaletteItem(4, new PaletteItem(4, palitem("5")));

    expect(reindexed).toBe(0);
  });
});
