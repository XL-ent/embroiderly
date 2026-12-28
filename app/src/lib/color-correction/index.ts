import { Color } from "pixi.js";

import { fromOklab, toOklab } from "~/lib/pattern/";
import type { BrandPaletteItem, PaletteItem } from "~/lib/pattern/";

type Rgb = [red: number, green: number, blue: number];
type Oklab = [lightness: number, a: number, b: number];

/** How to change the colors of crosses. */
export interface ColorCorrection {
  /**
   * In the range `-1..1`, where `0` means no change.
   * They match the CSS `brightness`, `contrast` and `saturate` filters with the factor `1 + value`, like in the image import.
   */
  brightness: number;
  contrast: number;
  saturation: number;

  /** The thread to change the colors towards. Without it, the four options below do nothing. */
  target: BrandPaletteItem | undefined;
  /** How far (`0..1`) the colors go towards the target. */
  strength: number;
  /** How much (`0..1`) of the light and shadow to keep. `0` makes the crosses flat. */
  shading: number;
  /** The maximum number of threads to change the colors to. */
  shades: number;

  /** Whether to use only the threads the pattern already has. */
  paletteOnly: boolean;
}

export const MAX_SHADES = 20;

export function createColorCorrection(): ColorCorrection {
  return {
    brightness: 0,
    contrast: 0,
    saturation: 0,
    target: undefined,
    strength: 1,
    shading: 1,
    shades: 5,
    paletteOnly: false,
  };
}

/** Whether the correction changes anything. */
export function isNeutral({ brightness, contrast, saturation, target, strength }: ColorCorrection) {
  return !hasAdjustments({ brightness, contrast, saturation }) && (!target || strength === 0);
}

function hasAdjustments({
  brightness,
  contrast,
  saturation,
}: Pick<ColorCorrection, "brightness" | "contrast" | "saturation">) {
  return brightness !== 0 || contrast !== 0 || saturation !== 0;
}

interface WeightedColor {
  palindex: number;
  color: Oklab;
  /** The number of crosses of this color. */
  weight: number;
}

interface Candidate<T> {
  thread: T;
  color: Oklab;
}

/**
 * Finds the new threads for the crosses.
 *
 * Unlike a photo, a pattern has only the colors of its palette, so all crosses of a color always get the same new one.
 * The recoloring matches the one of the image import (`recolor.rs`). The adjustments are applied after it, so they work for the target too.
 *
 * @param usage The number of the crosses to change by their palette index.
 * @param palette The palette of the pattern.
 * @param catalog Other threads which can be used.
 * @returns The new threads by the current palette index. Colors which stay the same are omitted.
 */
export function correctColors(
  usage: ReadonlyMap<number, number>,
  palette: readonly PaletteItem[],
  catalog: readonly BrandPaletteItem[],
  correction: ColorCorrection,
): Map<number, BrandPaletteItem> {
  const result = new Map<number, BrandPaletteItem>();
  if (isNeutral(correction)) return result;

  let colors: WeightedColor[] = [...usage].flatMap(([palindex, weight]) => {
    const item = palette[palindex];
    return item && weight > 0 ? [{ palindex, color: toOklab(item.color), weight }] : [];
  });
  if (!colors.length) return result;

  const { target, strength } = correction;
  const recolored = target !== undefined && strength > 0;
  const adjusted = hasAdjustments(correction);
  if (recolored) colors = recolor(colors, toOklab(target.color), correction);
  if (adjusted) colors = colors.map((c) => ({ ...c, color: adjust(c.color, correction) }));

  // The first of equal colors wins, so the threads of the palette are preferred.
  const threads: BrandPaletteItem[] = [...palette];
  if (target && !palette.some((item) => isSameThread(item, target))) threads.push(target);
  if (!correction.paletteOnly) {
    threads.push(...catalog.filter((thread) => !palette.some((item) => isSameThread(item, thread))));
  }
  let candidates = threads.map((thread) => ({ thread, color: toOklab(thread.color) }));

  if (recolored) {
    // At the full strength the chosen thread itself must be there.
    const chosen = candidates.find(({ thread }) => isSameThread(thread, target))!;
    candidates = pickThreads(strength === 1 && !adjusted ? [chosen] : [], colors, correction.shades, candidates);
  }

  for (const { palindex, color } of colors) {
    const current = palette[palindex]!;
    // A color out of reach of the adjustments (e.g. gray for the saturation) keeps its thread, even if it isn't unique.
    if (!recolored && distance(color, toOklab(current.color)) < 1e-6) continue;
    const { thread } = findClosest(color, candidates);
    if (!isSameThread(thread, current)) result.set(palindex, thread);
  }
  return result;
}

/** Threads are matched by brand and number. Blends and custom colors may have no number, so their colors are compared. */
function isSameThread(a: BrandPaletteItem, b: BrandPaletteItem) {
  return a === b || (a.brand === b.brand && a.number === b.number && (a.number !== "" || a.hex === b.hex));
}

/** Moves the colors towards the target, keeping the light and shadow. */
function recolor(colors: WeightedColor[], target: Oklab, { strength, shading }: ColorCorrection): WeightedColor[] {
  const total = colors.reduce((sum, { weight }) => sum + weight, 0);
  const average = colors.reduce((sum, { color, weight }) => sum + color[0] * weight, 0) / total;
  return colors.map(({ color, ...rest }) => {
    const shaded = shade(target, (color[0] - average) * shading);
    return { ...rest, color: color.map((value, i) => value + (shaded[i]! - value) * strength) as Oklab };
  });
}

/** Makes the color lighter or darker. The closer it gets to white or black, the less saturated it becomes. */
function shade([lightness, a, b]: Oklab, difference: number): Oklab {
  const shaded = clamp(lightness + difference);
  let chroma = 1;
  if (shaded < lightness) chroma = shaded / lightness;
  else if (shaded > lightness) chroma = (1 - shaded) / (1 - lightness);
  chroma = Math.sqrt(chroma);
  return [shaded, a * chroma, b * chroma];
}

/** Applies the brightness, contrast and saturation (in this order). */
function adjust(color: Oklab, { brightness, contrast, saturation }: ColorCorrection): Oklab {
  const [r, g, b] = fromOklab(color).map((value) =>
    clamp((Math.min(value * (1 + brightness), 1) - 0.5) * (1 + contrast) + 0.5),
  ) as Rgb;
  const luma = 0.213 * r + 0.715 * g + 0.072 * b;
  return toOklab(new Color([r, g, b].map((value) => clamp((value - luma) * (1 + saturation) + luma))));
}

/**
 * Adds the candidates that bring the colors closest to what they should be to the already picked ones,
 * until there are `size` of them or no candidate improves the result.
 */
function pickThreads<T>(
  fixed: Candidate<T>[],
  colors: WeightedColor[],
  size: number,
  candidates: Candidate<T>[],
): Candidate<T>[] {
  const picked = [...fixed];
  const error = (threads: Candidate<T>[]) =>
    colors.map(({ color }) => Math.min(...threads.map((thread) => distance(color, thread.color)), 4));

  while (picked.length < Math.max(size, 1)) {
    const errors = error(picked);
    let best: { thread: Candidate<T>; gain: number } | undefined;
    for (const thread of candidates) {
      let gain = 0;
      colors.forEach(({ color, weight }, i) => {
        gain += Math.max(errors[i]! - distance(color, thread.color), 0) * weight;
      });
      if (gain > (best?.gain ?? 1e-9)) best = { thread, gain };
    }
    if (!best) break;
    picked.push(best.thread);
  }

  refineThreads(picked, fixed.length, colors, candidates);
  return picked;
}

/**
 * Replaces the picked threads (except for the first `fixed` ones) with those closest to the average of the colors
 * they are used for, as the first picks are too general once there are more of them.
 */
function refineThreads<T>(picked: Candidate<T>[], fixed: number, colors: WeightedColor[], candidates: Candidate<T>[]) {
  const MAX_ITERATIONS = 10;

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    const groups = new Map<Candidate<T>, WeightedColor[]>();
    for (const color of colors) {
      const thread = findClosest(color.color, picked);
      groups.set(thread, [...(groups.get(thread) ?? []), color]);
    }

    let changed = false;
    for (let i = fixed; i < picked.length; i++) {
      const group = groups.get(picked[i]!);
      if (!group) continue;
      const total = group.reduce((sum, { weight }) => sum + weight, 0);
      const average = [0, 1, 2].map((c) => group.reduce((sum, g) => sum + g.color[c]! * g.weight, 0) / total) as Oklab;
      const thread = findClosest(average, candidates);
      if (picked.includes(thread)) continue;
      picked[i] = thread;
      changed = true;
    }
    if (!changed) return;
  }
}

function findClosest<T>(color: Oklab, candidates: Candidate<T>[]): Candidate<T> {
  let closest = candidates[0]!;
  let min = Infinity;
  for (const candidate of candidates) {
    const d = distance(color, candidate.color);
    if (d >= min) continue;
    min = d;
    closest = candidate;
  }
  return closest;
}

/** The squared distance. */
function distance(a: Oklab, b: Oklab) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

function clamp(value: number) {
  return Math.min(Math.max(value, 0), 1);
}
