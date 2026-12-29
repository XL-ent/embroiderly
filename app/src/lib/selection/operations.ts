import { FullStitch, FullStitchKind, LineStitch, NodeStitch, toOklab } from "~/lib/pattern/";
import type { Layer, PaletteItem, Stitch } from "~/lib/pattern/";

import { flipCell, rotationTransform, SelectionMask } from "./mask.ts";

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
export function selectedFullStitches(layer: Layer, mask: SelectionMask) {
  return layer.fullstitches.filter((s) => s.kind === FullStitchKind.Full && mask.has(s.x, s.y));
}

/**
 * Whether a stitch of any kind is inside the selection.
 * Lines, knots and beads may lie on the borders of cells, so the outline of the selection is inside too.
 */
export function isStitchSelected(mask: SelectionMask, stitch: Stitch): boolean {
  const touches = (x: number, y: number) =>
    [Math.floor(x), Math.ceil(x) - 1].some((cx) => [Math.floor(y), Math.ceil(y) - 1].some((cy) => mask.has(cx, cy)));

  if (stitch instanceof NodeStitch) return touches(stitch.x, stitch.y);
  if (stitch instanceof LineStitch) {
    const [dx, dy] = [stitch.x[1] - stitch.x[0], stitch.y[1] - stitch.y[0]];
    // A line may start and end in the selection, but leave it on the way.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 4));
    return Array.from({ length: steps }, (_, i) => (i + 0.5) / steps).every((t) =>
      touches(stitch.x[0] + dx * t, stitch.y[0] + dy * t),
    );
  }
  return mask.has(Math.floor(stitch.x), Math.floor(stitch.y));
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

/** Moves the full crosses in the selection by the given number of cells (crosses moved outside the pattern are dropped). */
export function moveSelection(layer: Layer, mask: SelectionMask, dx: number, dy: number): LayerChanges {
  const remove = selectedFullStitches(layer, mask);
  const add = remove
    .map((s) => new FullStitch({ x: s.x + dx, y: s.y + dy, palindex: s.palindex, kind: FullStitchKind.Full }))
    .filter((s) => s.x >= 0 && s.y >= 0 && s.x < mask.width && s.y < mask.height);
  return { layerIndex: layer.index, remove, add };
}

/** Rotates the full crosses in the selection by 90° clockwise (see `rotationTransform`). */
export function rotateSelection(layer: Layer, mask: SelectionMask): LayerChanges {
  const bounds = mask.bounds;
  if (!bounds) return { layerIndex: layer.index, remove: [], add: [] };

  const transform = rotationTransform(bounds, mask.width, mask.height);
  const remove = selectedFullStitches(layer, mask);
  const add = remove
    .map((s) => {
      const [x, y] = transform(s.x, s.y);
      return new FullStitch({ x, y, palindex: s.palindex, kind: FullStitchKind.Full });
    })
    .filter((s) => s.x >= 0 && s.y >= 0 && s.x < mask.width && s.y < mask.height);
  return { layerIndex: layer.index, remove, add };
}

/** A copied fragment: the selected cells and the full crosses in them, relative to the selection bounds. */
export interface SelectionFragment {
  /** The top-left corner of the fragment in the pattern it was copied from. */
  origin: { x: number; y: number };
  width: number;
  height: number;
  /** The selected cells (relative). */
  cells: { x: number; y: number }[];
  /** The crosses (relative) with their palette index in the source pattern. */
  stitches: { x: number; y: number; palindex: number }[];
}

/** Copies the selected cells and the full crosses in them. */
export function copySelection(layer: Layer, mask: SelectionMask): SelectionFragment | undefined {
  const bounds = mask.bounds;
  if (!bounds) return undefined;

  const cells: { x: number; y: number }[] = [];
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      if (mask.has(x, y)) cells.push({ x: x - bounds.minX, y: y - bounds.minY });
    }
  }
  const stitches = selectedFullStitches(layer, mask).map((s) => ({
    x: s.x - bounds.minX,
    y: s.y - bounds.minY,
    palindex: s.palindex,
  }));
  return {
    origin: { x: bounds.minX, y: bounds.minY },
    width: bounds.maxX - bounds.minX + 1,
    height: bounds.maxY - bounds.minY + 1,
    cells,
    stitches,
  };
}

/** Returns the top-left corner closest to the given one at which the fragment fits into the pattern (if it can fit). */
export function fitFragment(fragment: SelectionFragment, x: number, y: number, width: number, height: number) {
  return {
    x: Math.max(0, Math.min(x, width - fragment.width)),
    y: Math.max(0, Math.min(y, height - fragment.height)),
  };
}

/** Mirrors a fragment within its bounds. */
export function flipFragment(fragment: SelectionFragment, direction: "horizontal" | "vertical"): SelectionFragment {
  const map = ({ x, y }: { x: number; y: number }) =>
    direction === "horizontal" ? { x: fragment.width - 1 - x, y } : { x, y: fragment.height - 1 - y };
  return {
    ...fragment,
    cells: fragment.cells.map(map),
    stitches: fragment.stitches.map((s) => ({ ...map(s), palindex: s.palindex })),
  };
}

/** Rotates a fragment by 90° clockwise around its center. */
export function rotateFragment(fragment: SelectionFragment): SelectionFragment {
  const { width: w, height: h } = fragment;
  const map = ({ x, y }: { x: number; y: number }) => ({ x: h - 1 - y, y: x });
  return {
    origin: { x: fragment.origin.x + Math.floor((w - h) / 2), y: fragment.origin.y + Math.floor((h - w) / 2) },
    width: h,
    height: w,
    cells: fragment.cells.map(map),
    stitches: fragment.stitches.map((s) => ({ ...map(s), palindex: s.palindex })),
  };
}

/**
 * Places a fragment into a pattern of the given size at its origin.
 * Cells outside the pattern are dropped.
 *
 * @param mapPalindex Maps a source palette index to the target one (`undefined` skips the cross).
 * @returns The crosses to add and the mask of the placed cells.
 */
export function placeFragment(
  fragment: SelectionFragment,
  width: number,
  height: number,
  mapPalindex: (palindex: number) => number | undefined,
) {
  const { x: x0, y: y0 } = fragment.origin;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;

  const mask = new SelectionMask(width, height);
  for (const { x, y } of fragment.cells) {
    if (inside(x0 + x, y0 + y)) mask.cells[(y0 + y) * width + x0 + x] = 1;
  }

  const add: FullStitch[] = [];
  for (const s of fragment.stitches) {
    const palindex = mapPalindex(s.palindex);
    if (palindex === undefined || !inside(x0 + s.x, y0 + s.y)) continue;
    add.push(new FullStitch({ x: x0 + s.x, y: y0 + s.y, palindex, kind: FullStitchKind.Full }));
  }
  return { add, mask };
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

/** Changes the color of the full crosses in the mask (empty cells stay empty, crosses of the same color are skipped). */
export function recolorSelection(layer: Layer, mask: SelectionMask, palindex: number): LayerChanges {
  const add: FullStitch[] = [];
  for (const { kind, x, y, palindex: current } of layer.fullstitches) {
    if (kind !== FullStitchKind.Full || current === palindex || !mask.has(x, y)) continue;
    add.push(new FullStitch({ x, y, palindex, kind }));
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
  if (contiguous) return floodMask(width, height, x, y, (index) => colors[index] === target);
  for (let i = 0; i < colors.length; i++) if (colors[i] === target) mask.cells[i] = 1;
  return mask;
}

/**
 * Selects the cells without crosses of any kind on the layer, so filling them replaces nothing.
 * An occupied cell selects nothing.
 *
 * @param contiguous Whether to select only the cells connected to the clicked one (by sides), or all empty cells.
 */
export function emptyCellsMask(layer: Layer, width: number, height: number, x: number, y: number, contiguous: boolean) {
  const occupied = new SelectionMask(width, height);
  for (const stitches of [layer.fullstitches, layer.partstitches]) {
    // Small stitches have fractional coordinates.
    for (const s of stitches) {
      const [cx, cy] = [Math.floor(s.x), Math.floor(s.y)];
      if (cx >= 0 && cy >= 0 && cx < width && cy < height) occupied.cells[cy * width + cx] = 1;
    }
  }
  if (x < 0 || y < 0 || x >= width || y >= height || occupied.has(x, y)) return new SelectionMask(width, height);
  return contiguous ? floodMask(width, height, x, y, (index) => occupied.cells[index] !== 1) : occupied.invert();
}

/** Selects the given cell and the matching cells connected to it (by sides). */
export function floodMask(width: number, height: number, x: number, y: number, matches: (index: number) => boolean) {
  const mask = new SelectionMask(width, height);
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
      if (n === -1 || mask.cells[n] === 1 || !matches(n)) continue;
      mask.cells[n] = 1;
      stack.push(n);
    }
  }
  return mask;
}

/** The Oklab distance that corresponds to the 100% tolerance of the magic wand. */
const MAX_WAND_DISTANCE = 0.3;

/**
 * Selects the cells with colors similar to the color of the full cross at the given cell: only the connected ones or all of them.
 * An empty cell selects nothing.
 * @param tolerance How different (`0..1`) the colors may be, since objects have many close shades.
 */
export function similarColorMask(
  layers: readonly Layer[],
  palette: readonly PaletteItem[],
  width: number,
  height: number,
  x: number,
  y: number,
  tolerance: number,
  contiguous = true,
) {
  const threads = new Int32Array(width * height).fill(-1);
  for (const layer of layers) {
    for (const s of layer.fullstitches) {
      if (s.kind !== FullStitchKind.Full) continue;
      if (s.x < 0 || s.y < 0 || s.x >= width || s.y >= height) continue;
      threads[s.y * width + s.x] = s.palindex;
    }
  }
  const target = x >= 0 && y >= 0 && x < width && y < height ? threads[y * width + x]! : -1;
  if (target === -1) return new SelectionMask(width, height);

  // Light and shadow vary within an object much more than its hue, so the lightness matters less.
  const colors = palette.map((item) => {
    const [lightness, a, b] = toOklab(item.color);
    return [lightness / 2, a, b];
  });
  const similar = colors.map(
    (color) => Math.hypot(...color.map((value, i) => value - colors[target]![i]!)) <= tolerance * MAX_WAND_DISTANCE,
  );
  const matches = (index: number) => similar[threads[index]!] ?? false;
  if (contiguous) return floodMask(width, height, x, y, matches);
  return new SelectionMask(
    width,
    height,
    Uint8Array.from(threads, (_, index) => Number(matches(index))),
  );
}
