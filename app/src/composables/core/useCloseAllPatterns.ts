import { useConfirm, useToast } from "@embroiderly/ui";

import { toRaw } from "vue";

import { useI18n } from "~/composables/";
import { pendingStudioExports } from "~/pdf-export/lib/studio/queue.ts";
import { usePatternFileStore } from "~/stores/";

/**
 * Returns a function that iterates all open patterns, prompting the user to save any dirty ones.
 *
 * For each dirty pattern the user can choose:
 * - "Yes" to save it and close it;
 * - "No" to discard the changes and close it;
 * - "Cancel" (or Escape) to abort closing altogether.
 *
 * @returns `true` when all patterns have been closed, or `false` if the user cancelled.
 */
export function useCloseAllPatterns() {
  const confirm = useConfirm();
  const toast = useToast();
  const { fluent } = useI18n();

  const patternFileStore = usePatternFileStore();

  async function closeAllPatterns() {
    const patterns = structuredClone(toRaw(patternFileStore.openedPatterns).map((op) => toRaw(op)));
    for (const pattern of patterns) {
      if (pattern.dirty) {
        const accepted = await confirm.open(fluent.$ta("unsaved-changes", { pattern: pattern.title })).result;
        // `undefined` means "Cancel", `false` means "No" (discard changes).
        if (accepted === undefined) return false;

        if (accepted) {
          const saved = await patternFileStore.savePattern(pattern.id);
          if (!saved) return false;
        }
      }
      await patternFileStore.closePattern(pattern.id, { force: true });
    }
    const exports = pendingStudioExports();
    if (exports) {
      toast.add({ color: "info", title: fluent.$t("pdf-export-studio-finishing") });
      await exports;
    }
    return true;
  }

  return { closeAllPatterns };
}
