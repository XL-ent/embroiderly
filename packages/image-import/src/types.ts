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

export const PriorityOptionsSchema = b.struct({
  /** The polygons that enclose the areas, in source image pixels (regardless of the crop). */
  areas: b.vec(b.vec(b.tuple(b.f32(), b.f32()))),
  /** The share (`0..1`) of the palette to pick from the areas. The rest is picked from the whole image. */
  share: b.f32(),
});
export type PriorityOptions = b.infer<typeof PriorityOptionsSchema>;

export const ImageImportOptionsSchema = b.struct({
  patternSize: b.tuple(b.u16(), b.u16()),
  paletteSize: b.u32(),
  quantization: QuantizationOptionsSchema,
  dithering: b.option(DitheringOptionsSchema),
  crop: b.option(CropOptionsSchema),
  background: b.option(BackgroundOptionsSchema),
  adjustments: b.option(AdjustmentOptionsSchema),
  priority: b.option(PriorityOptionsSchema),
});
export type ImageImportOptions = b.infer<typeof ImageImportOptionsSchema>;
