import { useToast } from "@embroiderly/ui";

import { useSessionStorage } from "@vueuse/core";
import { onMounted } from "vue";

import { useI18n } from "~/composables/";
import { LoggerService } from "~/services/";
import { StartupAction, useSettingsStore } from "~/settings/";
import { usePatternFileStore } from "~/stores/";
import { MAIN_WINDOW_LABEL, isMainWindow, patternFilesStorageKey, windowLabels } from "~/utils/windows.ts";

/** Handles app startup actions, such as opening a pattern on startup. */
export function useAppStartup() {
  const { fluent } = useI18n();
  const toast = useToast();

  const patternFileStore = usePatternFileStore();
  const settingsStore = useSettingsStore();

  const startupHandled = useSessionStorage("embroiderly-startup-handled", false);

  async function handleFileAssociations(files: string[]) {
    for (const filePath of files) {
      try {
        const patternId = await patternFileStore.openPattern({ filePath });
        if (patternId) patternFileStore.switchPattern(patternId);
      } catch (error) {
        LoggerService.error(`Failed to open pattern from path (${filePath}): ${error}`);
        toast.add({
          type: "foreground",
          color: "error",
          title: fluent.$t("error"),
          description: fluent.$t("startup-file-association-failure", {
            filePath: filePath.replaceAll("\\", "/").split("/").pop() ?? filePath,
          }),
        });
      }
    }
  }

  /** Adds patterns handed over from another window. */
  function handleMovedPatterns(patterns: { id: string; title: string }[]) {
    patternFileStore.adoptPatterns(patterns);
    const first = patterns[0];
    if (first) patternFileStore.switchPattern(first.id);
  }

  /**
   * Brings back patterns left in additional windows that are no longer open
   * (e.g. the app was terminated while they were open), so they are not lost.
   */
  async function adoptOrphanedWindowPatterns() {
    const prefix = patternFilesStorageKey("window-");
    const keys = Object.keys(localStorage).filter((key) => key.startsWith(prefix));
    if (!keys.length) return;

    const openLabels = new Set(await windowLabels());
    for (const key of keys) {
      const label = key.slice(patternFilesStorageKey(MAIN_WINDOW_LABEL).length + 1);
      if (openLabels.has(label)) continue;

      try {
        const state = JSON.parse(localStorage.getItem(key) ?? "{}") as {
          openedPatterns?: { id: string; title: string; dirty?: boolean }[];
        };
        patternFileStore.adoptPatterns(state.openedPatterns ?? []);
      } catch (error) {
        LoggerService.error(`Failed to restore patterns of the closed window (${label}): ${error}`);
      }
      localStorage.removeItem(key);
    }
  }

  async function handleOpenOnStartup() {
    switch (settingsStore.startup.action) {
      case StartupAction.NewPattern: {
        const id = await patternFileStore.createPattern();
        patternFileStore.switchPattern(id);
        break;
      }
      case StartupAction.CustomTemplate: {
        if (settingsStore.startup.patternTemplate) {
          try {
            const id = await patternFileStore.openPattern({ template: settingsStore.startup.patternTemplate });
            patternFileStore.switchPattern(id);
          } catch (error) {
            LoggerService.error(`Failed to open pattern from template: ${error}`);
            toast.add({
              type: "foreground",
              color: "error",
              title: fluent.$t("error"),
              description: fluent.$t("startup-template-failure", {
                filePath: settingsStore.startup.patternTemplate,
              }),
            });
          }
        }
        break;
      }
    }
  }

  onMounted(async () => {
    if (!startupHandled.value) {
      startupHandled.value = true;

      const openedFiles = window.openedFiles ?? [];
      const movedPatterns = window.movedPatterns ?? [];

      if (__TAURI__ && isMainWindow()) await adoptOrphanedWindowPatterns();

      // File associations are only relevant for Tauri, since there is no such a feature in the browsers.
      if (__TAURI__) await handleFileAssociations(openedFiles);

      if (movedPatterns.length) handleMovedPatterns(movedPatterns);

      // Handle the "Open on Startup" action only in the main window and only if there is no pattern open yet from the previous steps.
      // Additional windows start empty unless patterns were moved into them.
      if (isMainWindow() && openedFiles.length === 0 && !patternFileStore.openedPatterns.length) {
        await handleOpenOnStartup();
      }
    }

    if (!patternFileStore.currentPatternId && patternFileStore.openedPatterns.length) {
      patternFileStore.switchPattern(patternFileStore.openedPatterns[0]!.id);
    }
  });
}
