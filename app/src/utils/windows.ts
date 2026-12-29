import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

/** The label of the window created on application startup (see `app/src-tauri/src/main.rs`). */
export const MAIN_WINDOW_LABEL = "main";

/** The prefix of the `localStorage` key under which each window keeps its list of opened patterns. */
export const PATTERN_FILES_STORE_ID = "embroiderly-pattern-files";

/** Returns the label of the current window. In the browser there is always a single "main" window. */
export function currentWindowLabel(): string {
  return __TAURI__ ? getCurrentWebviewWindow().label : MAIN_WINDOW_LABEL;
}

/** Whether the current window is the main (startup) window. */
export function isMainWindow(): boolean {
  return currentWindowLabel() === MAIN_WINDOW_LABEL;
}

/**
 * Returns the `localStorage` key of the opened patterns list for the given window.
 * The main window keeps the original key so existing sessions are restored as before.
 */
export function patternFilesStorageKey(label = currentWindowLabel()): string {
  return label === MAIN_WINDOW_LABEL ? PATTERN_FILES_STORE_ID : `${PATTERN_FILES_STORE_ID}@${label}`;
}

/** Opens an additional application window, optionally moving the given patterns into it. */
export function openWindow(patterns: { id: string; title: string; fileModified?: number }[] = []): Promise<string> {
  return invoke<string>("open_window", { patterns });
}

/** Returns the labels of all currently open application windows. */
export function windowLabels(): Promise<string[]> {
  return invoke<string[]>("window_labels");
}

/** Returns the patterns opened in other windows, as those windows keep them in the shared `localStorage`. */
export async function patternsInOtherWindows(): Promise<{ id: string }[]> {
  const current = currentWindowLabel();
  const patterns: { id: string }[] = [];
  for (const label of await windowLabels()) {
    if (label === current) continue;
    const state = JSON.parse(localStorage.getItem(patternFilesStorageKey(label)) ?? "{}") as {
      openedPatterns?: { id: string }[];
    };
    patterns.push(...(state.openedPatterns ?? []));
  }
  return patterns;
}

/** Returns the files passed to the running application since the last call (see `app/src-tauri/src/main.rs`). */
export function takeOpenedFiles(): Promise<string[]> {
  return invoke<string[]>("take_opened_files");
}
