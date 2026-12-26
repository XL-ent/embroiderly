import { b } from "@zorsh/zorsh";

export const QuantizationOptionsSchema = b.struct({
  samplingFactor: b.f32(),
});
export type QuantizationOptions = b.infer<typeof QuantizationOptionsSchema>;

export const DitheringOptionsSchema = b.struct({
  errorDiffusion: b.f32(),
});
export type DitheringOptions = b.infer<typeof DitheringOptionsSchema>;

/** The area of the source image to use, in source image pixels. */
export const CropOptionsSchema = b.struct({
  x: b.u32(),
  y: b.u32(),
  width: b.u32(),
  height: b.u32(),
});
export type CropOptions = b.infer<typeof CropOptionsSchema>;

export const BackgroundOptionsSchema = b.struct({
  /** The background color as sRGB components. */
  color: b.tuple(b.u8(), b.u8(), b.u8()),
  /** How far (`0..1`) a pixel color may be from the background color to be removed. */
  tolerance: b.f32(),
  /** Whether to remove only the background area connected to the image edges. */
  contiguous: b.bool(),
});
export type BackgroundOptions = b.infer<typeof BackgroundOptionsSchema>;

/**
 * Color adjustments of the source image in the range `-1..1`, where `0` means no change.
 * They match the CSS `brightness`, `contrast` and `saturate` filters with the factor `1 + value`.
 */
export const AdjustmentOptionsSchema = b.struct({
  brightness: b.f32(),
  contrast: b.f32(),
  saturation: b.f32(),
});
export type AdjustmentOptions = b.infer<typeof AdjustmentOptionsSchema>;

/** Changes the colors of an area towards the chosen color. */
export const RecolorOptionsSchema = b.struct({
  /** The polygons that make up the area by the even-odd rule, in source image pixels (regardless of the crop). */
  area: b.vec(b.vec(b.tuple(b.f32(), b.f32()))),
  /** The chosen color as sRGB components. */
  color: b.tuple(b.u8(), b.u8(), b.u8()),
  /** How far (`0..1`) the colors go towards the chosen one. `0` leaves the area as is. */
  strength: b.f32(),
  /** How much (`0..1`) of the light and shadow to keep. `0` makes the area flat. */
  shading: b.f32(),
  /** The maximum number of threads in the area. */
  shades: b.u32(),
  /** Whether to use only the threads the pattern already has (and the chosen one). */
  paletteOnly: b.bool(),
});
export type RecolorOptions = b.infer<typeof RecolorOptionsSchema>;

export const ImageImportOptionsSchema = b.struct({
  patternSize: b.tuple(b.u16(), b.u16()),
  paletteSize: b.u32(),
  quantization: QuantizationOptionsSchema,
  dithering: b.option(DitheringOptionsSchema),
  crop: b.option(CropOptionsSchema),
  background: b.option(BackgroundOptionsSchema),
  adjustments: b.option(AdjustmentOptionsSchema),
  /** The areas to recolor in the converted image, in order. */
  recolors: b.vec(RecolorOptionsSchema),
});
export type ImageImportOptions = b.infer<typeof ImageImportOptionsSchema>;
