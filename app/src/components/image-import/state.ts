import type { AdjustmentOptions, CropOptions, ImageImportOptions } from "@embroiderly/image-import";

/** A point in source image pixels. */
export type AreaPoint = [x: number, y: number];
/** A polygon that encloses an area of the source image. */
export type PriorityArea = AreaPoint[];

/** All settings the user can change in the import dialog, except for the palette choice. */
export interface ImageImportSettings {
  crop: CropOptions;
  /** How many times the image is stretched vertically in the pattern. */
  stretch: number;
  aspectRatioLocked: boolean;
  removeBackground: boolean;
  background: { color: string; tolerance: number; contiguous: boolean };
  adjustments: AdjustmentOptions;
  /** The areas whose colors are given priority, and the share of the palette for them. */
  priority: { areas: PriorityArea[]; share: number };
  options: Omit<Required<ImageImportOptions>, "crop" | "background" | "adjustments" | "priority">;
  applyDithering: boolean;
}

/** The state of the import dialog, to continue in another window. */
export interface ImageImportState {
  /** The chosen palette as `<group>/<name>`. */
  palette: string;
  /** The chosen image, if any, along with the settings for it. */
  image?: { name: string; type: string; content: Uint8Array; settings: ImageImportSettings };
}
