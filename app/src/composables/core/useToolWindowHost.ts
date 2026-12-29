import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

import { onUnmounted } from "vue";

import { useEditor, usePaletteSymbols } from "~/composables/";
import { PatternPdf } from "~/lib/pattern/";
import { mergePatternPdf } from "~/pdf-export/lib/merge/";
import { usePatternFileStore, usePatternStore } from "~/stores/";
import { notifyPatternChanged, onWindowRequest } from "~/utils/tool-windows.ts";
import { currentWindowLabel } from "~/utils/windows.ts";

/** Serves other windows (see `utils/tool-windows.ts`): applies the results of tool windows to the patterns of this one. */
export function useToolWindowHost() {
  if (!__TAURI__) return;

  const { events } = useEditor();
  const { assignSymbols } = usePaletteSymbols();
  const patternStore = usePatternStore();
  const patternFileStore = usePatternFileStore();

  events.on("app:pattern-changed", notifyPatternChanged);

  const listeners = [
    onWindowRequest("save-pdf", ({ patternId, base, pdf }) => {
      if (!patternFileStore.openedPatterns.some((p) => p.id === patternId)) return undefined;
      return (async () => {
        // The pattern may be changed here in the meantime (e.g. the pattern information is stored in the PDF files too).
        const pattern = await patternFileStore.getPattern(patternId);
        const merged = mergePatternPdf(PatternPdf.deserialize(base), PatternPdf.deserialize(pdf), pattern.pdf);
        await patternStore.updatePatternPdf(merged, pattern);
      })();
    }),

    onWindowRequest("finish-import", ({ opener, pattern }) => {
      if (opener !== currentWindowLabel()) return undefined;
      return (async () => {
        patternFileStore.switchPattern(await patternFileStore.addPattern(await assignSymbols(pattern)));
        await getCurrentWebviewWindow().setFocus();
      })();
    }),

    // Not from a tool window: the file of the pattern was opened once more, and another window has got it.
    onWindowRequest("show-pattern", ({ patternId, filePath }) => {
      if (!patternFileStore.openedPatterns.some((p) => p.id === patternId)) return undefined;
      return (async () => {
        await getCurrentWebviewWindow().unminimize();
        await getCurrentWebviewWindow().setFocus();
        // The pattern is found among the ones of this window.
        const id = await patternFileStore.openPattern({ filePath });
        if (id) patternFileStore.switchPattern(id);
      })();
    }),
  ];

  onUnmounted(() => {
    events.off("app:pattern-changed", notifyPatternChanged);
    for (const stop of listeners) stop();
  });
}
