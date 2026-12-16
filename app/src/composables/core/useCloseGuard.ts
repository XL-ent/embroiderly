import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

import { useTauriListener } from "~/composables/tauri/";
import { LoggerService } from "~/services/";
import { usePatternFileStore } from "~/stores/";
import { isMainWindow, patternFilesStorageKey } from "~/utils/windows.ts";

import { useCloseAllPatterns } from "./useCloseAllPatterns.ts";

/**
 * Attaches a close guard to the window:
 * - In Tauri, prompting the user to save any dirty patterns before closing.
 * - In browser, no actions are taken (open patterns are restored next time).
 */
export function useCloseGuard() {
  const { closeAllPatterns } = useCloseAllPatterns();
  const patternFileStore = usePatternFileStore();

  if (__TAURI__) {
    const appWindow = getCurrentWebviewWindow();

    // Prevents re-entering the guard when the user clicks the close button again while it is still running.
    let closing = false;

    useTauriListener(
      appWindow.onCloseRequested(async (event) => {
        // Always take over the close request and destroy the window ourselves.
        // Otherwise, if anything below throws, the window is never destroyed and the app looks frozen.
        event.preventDefault();
        if (closing) return;
        closing = true;

        let canClose: boolean;
        try {
          canClose = await closeAllPatterns();
        } catch (err) {
          LoggerService.error(`Failed to close patterns on exit: ${err instanceof Error ? err.message : err}`);
          // Only exit if no unsaved changes would be lost.
          canClose = !patternFileStore.openedPatterns.some((p) => p.dirty);
        } finally {
          closing = false;
        }

        if (canClose) {
          // Additional windows are not restored on the next start, so drop their session entry.
          // If some patterns are still listed (closing failed), keep it: the main window adopts them on the next start.
          if (!isMainWindow() && !patternFileStore.openedPatterns.length) {
            localStorage.removeItem(patternFilesStorageKey());
          }
          await appWindow.destroy();
        }
      }),
    );
  }

  // There is no clean way to intercept the close event and perform arbitrary actions in the browser.
  // So, do nothing and just let open patterns to be restored next time, since app state is stored in IndexedDB.
}
