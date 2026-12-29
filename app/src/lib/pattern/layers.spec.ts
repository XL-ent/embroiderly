import { describe, expect, test } from "vitest";

import overlapping from "../../../../testdata/layers/overlapping.json" with { type: "json" };

import { calculateFlossUsage } from "./floss-usage.ts";
import { Layer, Layers } from "./layers.ts";
import { FullStitch, FullStitchKind, NodeStitchKind } from "./stitches.ts";

describe("Layers", () => {
  test("creates with no layers when no data provided", () => {
    const layers = new Layers();
    expect(layers.length).toBe(0);
    expect(layers.positions).toEqual([]);
  });

  test("returns layers in visual order", () => {
    const layers = new Layers([new Layer(0, { name: "A" }), new Layer(1, { name: "B" }), new Layer(2, { name: "C" })]);
    layers.positions = [2, 0, 1];

    const visualOrder = layers.itemsInVisualOrder;
    expect(visualOrder.length).toBe(3);
    expect(visualOrder[0]!.name).toBe("C");
    expect(visualOrder[1]!.name).toBe("A");
    expect(visualOrder[2]!.name).toBe("B");
  });

  test("inserts layer at specific index and updates positions", () => {
    const layers = new Layers([new Layer(0, { name: "A" }), new Layer(1, { name: "B" }), new Layer(2, { name: "C" })]);

    layers.insert(1, new Layer(1, { name: "D" }));

    expect(layers.length).toBe(4);
    expect(layers.get(1)!.name).toBe("D");
    expect(layers.positions).toEqual([1, 0, 2, 3]);

    const visualOrder = layers.itemsInVisualOrder;
    expect(visualOrder[0]!.name).toBe("D");
    expect(visualOrder[1]!.name).toBe("A");
    expect(visualOrder[2]!.name).toBe("B");
    expect(visualOrder[3]!.name).toBe("C");
  });

  test("inserts layer at beginning and updates all positions", () => {
    const layers = new Layers([new Layer(0, { name: "A" }), new Layer(1, { name: "B" })]);

    layers.insert(0, new Layer(0, { name: "C" }));

    expect(layers.length).toBe(3);
    expect(layers.get(0)!.name).toBe("C");
    expect(layers.positions).toEqual([1, 2, 0]);
    expect(layers.items.map((layer) => layer.index)).toEqual([0, 1, 2]);
  });

  test("removes layer and updates positions", () => {
    const layers = new Layers([new Layer(0, { name: "A" }), new Layer(1, { name: "B" }), new Layer(2, { name: "C" })]);

    const removed = layers.remove(1);
    expect(removed.name).toBe("B");

    expect(layers.length).toBe(2);
    expect(layers.positions).toEqual([0, 1]);
    expect(layers.items.map((layer) => layer.index)).toEqual([0, 1]);
    expect(layers.get(0)!.name).toBe("A");
    expect(layers.get(1)!.name).toBe("C");
  });

  test("removes layer with reordered positions", () => {
    const layers = new Layers([
      new Layer(0, { name: "A" }),
      new Layer(1, { name: "B" }),
      new Layer(2, { name: "C" }),
      new Layer(3, { name: "D" }),
    ]);
    layers.positions = [2, 0, 3, 1];

    const removed = layers.remove(1);
    expect(removed.name).toBe("B");

    expect(layers.length).toBe(3);
    expect(layers.positions).toEqual([1, 0, 2]);

    const visualOrder = layers.itemsInVisualOrder;
    expect(visualOrder[0]!.name).toBe("C");
    expect(visualOrder[1]!.name).toBe("A");
    expect(visualOrder[2]!.name).toBe("D");
  });

  test("positions setter updates visual order", () => {
    const layers = new Layers([new Layer(0, { name: "A" }), new Layer(1, { name: "B" }), new Layer(2, { name: "C" })]);

    layers.positions = [2, 1, 0];
    expect(layers.positions).toEqual([2, 1, 0]);

    const visualOrder = layers.itemsInVisualOrder;
    expect(visualOrder[0]!.name).toBe("C");
    expect(visualOrder[1]!.name).toBe("B");
    expect(visualOrder[2]!.name).toBe("A");
  });
});

describe("Layer", () => {
  test("creates with stable index", () => {
    const layer = new Layer(3, { name: "My Layer" });
    expect(layer.index).toBe(3);
    expect(layer.name).toBe("My Layer");
  });

  test("defaults all visibility flags to true", () => {
    const layer = new Layer(0);
    const vis = layer.getVisibility();
    expect(vis.visible).toBe(true);
    expect(vis.fullstitchesVisible).toBe(true);
    expect(vis.petitestitchesVisible).toBe(true);
    expect(vis.halfstitchesVisible).toBe(true);
    expect(vis.quarterstitchesVisible).toBe(true);
    expect(vis.backstitchesVisible).toBe(true);
    expect(vis.straightstitchesVisible).toBe(true);
    expect(vis.frenchknotsVisible).toBe(true);
    expect(vis.beadsVisible).toBe(true);
  });

  test("hasStitchKind tells apart the kinds stored together", () => {
    const petite = new FullStitch({ x: 0, y: 0, palindex: 0, kind: FullStitchKind.Petite });
    const layer = new Layer(0, { fullstitches: [petite] });
    expect(layer.hasStitchKind(FullStitchKind.Petite)).toBe(true);
    expect(layer.hasStitchKind(FullStitchKind.Full)).toBe(false);
    expect(layer.hasStitchKind(NodeStitchKind.Bead)).toBe(false);
  });

  test("setVisibility updates all flags", () => {
    const layer = new Layer(0);
    layer.setVisibility({
      visible: false,
      fullstitchesVisible: false,
      petitestitchesVisible: false,
      halfstitchesVisible: false,
      quarterstitchesVisible: false,
      backstitchesVisible: false,
      straightstitchesVisible: false,
      frenchknotsVisible: false,
      beadsVisible: false,
    });

    const vis = layer.getVisibility();
    expect(vis.visible).toBe(false);
    expect(vis.fullstitchesVisible).toBe(false);
    expect(vis.petitestitchesVisible).toBe(false);
    expect(vis.halfstitchesVisible).toBe(false);
    expect(vis.quarterstitchesVisible).toBe(false);
    expect(vis.backstitchesVisible).toBe(false);
    expect(vis.straightstitchesVisible).toBe(false);
    expect(vis.frenchknotsVisible).toBe(false);
    expect(vis.beadsVisible).toBe(false);
  });
});

describe("Layers.flattenVisible", () => {
  const cross = (x: number, palindex: number) => new FullStitch({ x, y: 0, palindex, kind: FullStitchKind.Full });

  test("leaves out hidden and covered crosses, and follows the order of layers", () => {
    const layers = new Layers([
      new Layer(0, { fullstitches: [cross(0, 0), cross(1, 0)] }),
      new Layer(1, { fullstitches: [cross(1, 1), cross(2, 1)] }),
      new Layer(2, { fullstitches: [cross(0, 2), cross(5, 2)], visible: false }),
    ]);
    const colors = () => Object.fromEntries(layers.flattenVisible().fullstitches.map((s) => [s.x, s.palindex]));

    layers.positions = [2, 1, 0];
    expect(colors()).toEqual({ 0: 0, 1: 1, 2: 1 });
    layers.positions = [0, 1, 2];
    expect(colors()).toEqual({ 0: 0, 1: 0, 2: 1 });
    expect(layers.get(0)!.fullstitches).toHaveLength(2);
  });

  // The counts come from the backend, which makes the chart: see `counts_the_same_stitches_as_the_thread_use`.
  test("gives the same stitches as the chart for every kind of overlapping stitches", () => {
    const layers = new Layers(
      overlapping.layers.map((data, index) => new Layer(index, data as unknown as Partial<Layer>)),
    );
    layers.positions = overlapping.positions;

    const visible = layers.flattenVisible();
    const usage = calculateFlossUsage(4, [visible], 2.54);
    const lines = (palindex: number, kind: string) =>
      visible.linestitches.filter((s) => s.palindex === palindex && s.kind === kind).length;
    const counts = usage.map(({ palindex, full, petite, half, quarter, frenchKnots, beads }) => ({
      full,
      petite,
      half,
      quarter,
      back: lines(palindex, "Back"),
      straight: lines(palindex, "Straight"),
      frenchKnots,
      beads,
    }));
    expect(counts).toEqual(overlapping.counts);
  });
});
