import type { AdjustmentOptions, CropOptions, ImageImportOptions } from "@embroiderly/image-import";

import type { RecolorArea } from "./recolor-areas.ts";

/** All settings the user can change in the import dialog, except for the palette choice. */
export interface ImageImportSettings {
  crop: CropOptions;
  /** How many times the image is stretched vertically in the pattern. */
  stretch: number;
  aspectRatioLocked: boolean;
  removeBackground: boolean;
  background: { color: string; tolerance: number; contiguous: boolean };
  adjustments: AdjustmentOptions;
  options: Omit<Required<ImageImportOptions>, "crop" | "background" | "adjustments" | "recolors">;
  applyDithering: boolean;
  recolorAreas: RecolorArea[];
  /** The index of the selected area, so undo brings back its outline too. */
  activeRecolorArea: number | null;
}

/** The state of the import dialog, to continue in another window. */
export interface ImageImportState {
  /** The chosen palette as `<group>/<name>`. */
  palette: string;
  /** The chosen image, if any, along with the settings for it. */
  image?: { name: string; type: string; content: Uint8Array; settings: ImageImportSettings };
}
