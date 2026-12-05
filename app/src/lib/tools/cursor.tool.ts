import { ReferenceImageView } from "~/lib/pixi/";

import type { PatternEditorTool, PatternEditorToolContext } from "./index.ts";

export class CursorTool implements PatternEditorTool {
  readonly name: "cursor";

  main({ event, ui }: PatternEditorToolContext) {
    if (event.path.some((el) => el instanceof ReferenceImageView)) {
      ui.referenceImage.focus();
    }
  }

  async release({ pattern, event, api, ui }: PatternEditorToolContext) {
    if (!event.path.some((el) => el instanceof ReferenceImageView)) {
      // If the reference image is not found in the event path,
      // we blur the reference image to ensure it's not focused.
      ui.referenceImage.blur();
    }

    // There is nothing to update if the pattern has no reference image.
    // The backend can't update the settings of a missing image.
    if (!pattern.referenceImage) return;

    const settings = ui.referenceImage.getSettings();
    if (settings) await api.updateReferenceImageSettings(settings);
  }
}
