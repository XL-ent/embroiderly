import type { CropOptions, RecolorOptions } from "@embroiderly/image-import";

import { toOklab } from "~/lib/pattern/";
import type { Pattern } from "~/lib/pattern/";
import { SelectionMask, floodMask } from "~/lib/selection/";

import { hexToRgb } from "./image-pixels.ts";

export interface Point {
  x: number;
  y: number;
}

/** An area of the pattern to recolor. Never changed in place, so the settings history can keep it as is. */
export interface RecolorArea extends Pick<RecolorOptions, "strength" | "shading" | "shades" | "paletteOnly"> {
  /** The polygons in source image pixels, so the area stays in place when the crop or the pattern size changes. */
  area: RecolorOptions["area"];
  /** The color picked from the pattern. The area is left as is until it's picked. */
  color: { hex: string; title: string } | null;
}

export type RecolorSelectionTool = "lasso" | "wand";
/** The tools which work on the pattern preview. */
export type RecolorTool = RecolorSelectionTool | "eyedropper";

export const MAX_RECOLOR_SHADES = 20;

/** The Oklab distance that corresponds to the 100% tolerance of the magic wand. */
const MAX_WAND_DISTANCE = 0.3;

export function createRecolorArea(area: RecolorArea["area"]): RecolorArea {
  return { area, color: null, strength: 1, shading: 1, shades: 5, paletteOnly: false };
}

/** Returns a copy of the areas with one of them changed. */
export function changeRecolorArea(areas: RecolorArea[], index: number, change: Partial<RecolorArea>): RecolorArea[] {
  const changed = [...areas];
  changed[index] = { ...areas[index]!, ...change };
  return changed;
}

/** Converts polygons of the pattern into source image pixels. */
export function toImageArea(polygons: Point[][], crop: CropOptions, width: number, height: number) {
  return polygons.map((points) =>
    points.map(({ x, y }): [number, number] => [
      crop.x + (x * crop.width) / width,
      crop.y + (y * crop.height) / height,
    ]),
  );
}

/** Returns the cells of the area in a pattern of the given size. */
export function toPatternMask(area: RecolorArea["area"], crop: CropOptions, width: number, height: number) {
  const polygons = area.map((points) =>
    points.map(([x, y]) => ({
      x: ((x - crop.x) * width) / crop.width,
      y: ((y - crop.y) * height) / crop.height,
    })),
  );
  return SelectionMask.polygons(width, height, polygons);
}

/**
 * Selects the cells with colors similar to the color of the given cell: only the connected ones or all of them.
 * Photos have many close shades, so unlike the magic wand of the editor, this one has a tolerance (`0..1`).
 */
export function similarColorMask(pattern: Pattern, x: number, y: number, tolerance: number, contiguous = true) {
  const { width, height } = pattern.fabric;
  const threads = new Int32Array(width * height).fill(-1);
  for (const layer of pattern.layers.items) {
    for (const stitch of layer.fullstitches) threads[stitch.y * width + stitch.x] = stitch.palindex;
  }
  const target = x >= 0 && y >= 0 && x < width && y < height ? threads[y * width + x]! : -1;
  if (target === -1) return new SelectionMask(width, height);

  // Light and shadow vary within an object much more than its hue, so the lightness matters less.
  const colors = pattern.palette.items.map((item) => {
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

/** Returns the import options of the areas which have a color. */
export function toRecolorOptions(areas: RecolorArea[]): RecolorOptions[] {
  return areas.flatMap(({ color, ...options }) => (color ? [{ ...options, color: hexToRgb(color.hex) }] : []));
}
