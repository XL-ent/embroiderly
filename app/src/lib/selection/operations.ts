import { FullStitch, FullStitchKind } from "~/lib/pattern/";
import type { Layer } from "~/lib/pattern/";

import { flipCell, SelectionMask } from "./mask.ts";

/**
 * The changes of one layer to apply in a single step.
 * The stitches are removed first, then added (replacing anything they conflict with).
 */
export interface LayerChanges {
  layerIndex: number;
  remove: FullStitch[];
  add: FullStitch[];
}

/**
 * Selection actions work only with full crosses for now.
 * Other stitch kinds (petites, halves, quarters, back stitches, knots, beads) are left untouched.
 */
function selectedFullStitches(layer: Layer, mask: SelectionMask) {
  return layer.fullstitches.filter((s) => s.kind === FullStitchKind.Full && mask.has(s.x, s.y));
}

/** Removes the full crosses in the selection. */
export function deleteSelection(layer: Layer, mask: SelectionMask): LayerChanges {
  return { layerIndex: layer.index, remove: selectedFullStitches(layer, mask), add: [] };
}

/**
 * Mirrors the full crosses in the selection within its bounds.
 * The crosses land wherever they are mirrored to, replacing whatever is there.
 */
export function flipSelection(layer: Layer, mask: SelectionMask, direction: "horizontal" | "vertical"): LayerChanges {
  const bounds = mask.bounds;
  if (!bounds) return { layerIndex: layer.index, remove: [], add: [] };

  const remove = selectedFullStitches(layer, mask);
  const add = remove.map((stitch) => {
    const [x, y] = flipCell(stitch.x, stitch.y, bounds, direction);
    return new FullStitch({ x, y, palindex: stitch.palindex, kind: FullStitchKind.Full });
  });
  return { layerIndex: layer.index, remove, add };
}

/** Fills every selected cell with a full cross of the given color (cells with the same color are skipped). */
export function fillSelection(layer: Layer, mask: SelectionMask, palindex: number): LayerChanges {
  const existing = new Map<number, number>();
  for (const s of layer.fullstitches) {
    if (s.kind === FullStitchKind.Full) existing.set(s.y * mask.width + s.x, s.palindex);
  }

  const add: FullStitch[] = [];
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      const index = y * mask.width + x;
      if (mask.cells[index] !== 1 || existing.get(index) === palindex) continue;
      add.push(new FullStitch({ x, y, palindex, kind: FullStitchKind.Full }));
    }
  }
  return { layerIndex: layer.index, remove: [], add };
}

/**
 * Selects cells by the color of the full cross at the given cell, like a magic wand.
 * An empty cell selects empty cells.
 *
 * @param contiguous Whether to select only the cells connected to the clicked one (by sides), or all cells of the color.
 */
export function magicWandMask(
  layers: Layer[],
  width: number,
  height: number,
  x: number,
  y: number,
  contiguous: boolean,
) {
  const mask = new SelectionMask(width, height);
  if (x < 0 || y < 0 || x >= width || y >= height) return mask;

  // The color of every cell (-1 = empty), taken from the topmost given layer which has a full cross there.
  const colors = new Int32Array(width * height).fill(-1);
  for (const layer of layers) {
    for (const s of layer.fullstitches) {
      if (s.kind !== FullStitchKind.Full) continue;
      if (s.x < 0 || s.y < 0 || s.x >= width || s.y >= height) continue;
      colors[s.y * width + s.x] = s.palindex;
    }
  }

  const target = colors[y * width + x]!;
  if (!contiguous) {
    for (let i = 0; i < colors.length; i++) if (colors[i] === target) mask.cells[i] = 1;
    return mask;
  }

  const stack = [y * width + x];
  mask.cells[y * width + x] = 1;
  while (stack.length) {
    const index = stack.pop()!;
    const cx = index % width;
    const cy = (index - cx) / width;
    const neighbors = [
      cx > 0 ? index - 1 : -1,
      cx < width - 1 ? index + 1 : -1,
      cy > 0 ? index - width : -1,
      cy < height - 1 ? index + width : -1,
    ];
    for (const n of neighbors) {
      if (n === -1 || mask.cells[n] === 1 || colors[n] !== target) continue;
      mask.cells[n] = 1;
      stack.push(n);
    }
  }
  return mask;
}
