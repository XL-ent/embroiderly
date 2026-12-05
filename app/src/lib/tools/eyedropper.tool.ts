import type { PatternEditorTool } from "./index.ts";

/**
 * The eyedropper tool selects the palette item of the stitch under the pointer.
 *
 * Picking is the same as holding `Shift` with any other tool, so the workspace handles it for both cases
 * and this tool has no actions of its own.
 */
export class EyedropperTool implements PatternEditorTool {
  readonly name = "eyedropper";

  main() {
    // Handled by the workspace.
  }
}
