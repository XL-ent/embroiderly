import type { CropOptions, RecolorOptions } from "@embroiderly/image-import";

import { hexToRgb } from "./image-pixels.ts";

export interface Point {
  x: number;
  y: number;
}

/** An area of the pattern to recolor. Never changed in place, so the settings history can keep it as is. */
export interface RecolorArea extends Pick<RecolorOptions, "strength" | "shading" | "shades" | "paletteOnly"> {
  /** The polygon in source image pixels, so the area stays in place when the crop or the pattern size changes. */
  area: RecolorOptions["area"];
  /** The color picked from the pattern. The area is left as is until it's picked. */
  color: { hex: string; title: string } | null;
}

/** The tools which work on the pattern preview. */
export type RecolorTool = "lasso" | "eyedropper";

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

/** Converts points of the pattern into source image pixels. */
export function toImagePoints(points: Point[], crop: CropOptions, width: number, height: number): RecolorArea["area"] {
  return points.map(({ x, y }) => [crop.x + (x * crop.width) / width, crop.y + (y * crop.height) / height]);
}

/** Converts source image pixels into points of the pattern. */
export function toPatternPoints(area: RecolorArea["area"], crop: CropOptions, width: number, height: number): Point[] {
  return area.map(([x, y]) => ({
    x: ((x - crop.x) * width) / crop.width,
    y: ((y - crop.y) * height) / crop.height,
  }));
}

/** Returns the import options of the areas which have a color. */
export function toRecolorOptions(areas: RecolorArea[]): RecolorOptions[] {
  return areas.flatMap(({ color, ...options }) => (color ? [{ ...options, color: hexToRgb(color.hex) }] : []));
}
