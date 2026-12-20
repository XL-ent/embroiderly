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

export const ImageImportOptionsSchema = b.struct({
  patternSize: b.tuple(b.u16(), b.u16()),
  paletteSize: b.u32(),
  quantization: QuantizationOptionsSchema,
  dithering: b.option(DitheringOptionsSchema),
  crop: b.option(CropOptionsSchema),
  background: b.option(BackgroundOptionsSchema),
});
export type ImageImportOptions = b.infer<typeof ImageImportOptionsSchema>;
