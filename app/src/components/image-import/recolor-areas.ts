import type { CropOptions, RecolorOptions } from "@embroiderly/image-import";

import { SelectionMask } from "~/lib/selection/";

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

/** Returns the import options of the areas which have a color. */
export function toRecolorOptions(areas: RecolorArea[]): RecolorOptions[] {
  return areas.flatMap(({ color, ...options }) => (color ? [{ ...options, color: hexToRgb(color.hex) }] : []));
}
