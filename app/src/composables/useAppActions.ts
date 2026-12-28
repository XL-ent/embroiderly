import { isEqual } from "es-toolkit";
import { computed } from "vue";

import { Fabric, deserializeFabricColors, ownPatternTitle, stripPatternExtension } from "~/lib/pattern/";
import { PATTERN_IMAGE_KINDS, readPatternMeta, suggestPatternMeta } from "~/pdf-export/lib/meta/";
import {
  WorkspaceLayout,
  useColorCorrectionStore,
  useEditorStateStore,
  usePatternFileStore,
  usePatternStore,
  useSelectionStore,
} from "~/stores/";
import { openWindow } from "~/utils/windows.ts";

import { useEditor } from "./useEditor.ts";
import { useEditorModals } from "./useEditorModals.ts";
import { useFilePicker } from "./useFilePicker.ts";
import { useI18n } from "./useI18n.ts";
import { usePaletteSymbols } from "./usePaletteSymbols.ts";

export interface AppAction {
  /** The label in the menu. */
  label: string;
  /** The icon in the menu. */
  icon?: string;
  /** The shortcut registered by the menu. */
  shortcut?: string;
  disabled?: boolean;
  /** Whether the option is on, for the actions which switch between options. */
  checked?: boolean;
  onSelect: () => unknown;

  /** The icon on the toolbar. */
  toolbarIcon: string;
  /** The label on the toolbar, if the menu's one is unclear outside the menu. */
  toolbarLabel?: string;
  /** A display-only shortcut, for the ones handled outside the menu. */
  toolbarShortcut?: string;
}

/** Actions shared by the application menu and the toolbar. */
export function useAppActions() {
  const { fluent } = useI18n();
  const { files } = useEditor();
  const modals = useEditorModals();
  const filePicker = useFilePicker();
  const { assignSymbols } = usePaletteSymbols();

  const patternStore = usePatternStore();
  const patternFileStore = usePatternFileStore();
  const editorStateStore = useEditorStateStore();
  const selectionStore = useSelectionStore();
  const colorCorrectionStore = useColorCorrectionStore();

  /** Saves the pattern together with the color correction shown on the canvas. */
  async function savePattern(as = false) {
    await selectionStore.commitPending();
    return await patternFileStore.savePattern(patternStore.pattern.id, as);
  }

  const actions = computed(() => {
    const noPattern = patternStore.pattern.isNil;
    const noSelection = !selectionStore.hasSelection;

    const layoutAction = (layout: WorkspaceLayout) => ({
      checked: editorStateStore.workspaceLayout === layout,
      onSelect: () => (editorStateStore.workspaceLayout = layout),
    });

    return {
      "file-create": {
        label: fluent.$t("app-menu-file-create"),
        toolbarIcon: "file-create",
        shortcut: "Control+N",
        onSelect() {
          modals.fabricModal.open({
            fabric: new Fabric(),
            mode: "create",
            async onSave(fabric) {
              patternFileStore.switchPattern(await patternFileStore.createPattern(fabric));
            },
          });
        },
      },
      "file-open": {
        label: fluent.$t("app-menu-file-open"),
        toolbarIcon: "file-open",
        shortcut: "Control+O",
        async onSelect() {
          const patternId = await patternFileStore.openPattern();
          if (patternId) patternFileStore.switchPattern(patternId);
        },
      },
      "file-save": {
        label: fluent.$t("app-menu-file-save"),
        toolbarIcon: "save",
        shortcut: "Control+S",
        disabled: noPattern,
        onSelect: () => savePattern(),
      },
      "file-save-as": {
        label: fluent.$t("app-menu-file-save-as"),
        toolbarIcon: "save-as",
        shortcut: "Control+Shift+S",
        disabled: noPattern,
        onSelect: () => savePattern(true),
      },
      "file-import-image": {
        label: fluent.$t("app-menu-file-import-image"),
        toolbarIcon: "image-import",
        toolbarLabel: fluent.$t("toolbar-import-image"),
        shortcut: "Control+I",
        async onSelect() {
          const patternBytes = await modals.imageImportModal.open().result;
          if (patternBytes) {
            const patternId = await patternFileStore.addPattern(await assignSymbols(patternBytes));
            patternFileStore.switchPattern(patternId);
          }
        },
      },
      "file-export-oxs": {
        label: "OXS",
        toolbarIcon: "export-oxs",
        toolbarLabel: fluent.$t("toolbar-export-oxs"),
        disabled: noPattern,
        async onSelect() {
          await selectionStore.commitPending();
          const { id, info } = patternStore.pattern;
          const tabTitle = patternFileStore.openedPatterns.find((p) => p.id === id)?.title ?? "pattern";
          const handle = await filePicker.save({
            suggestedName: `${ownPatternTitle(info.title) || stripPatternExtension(tabTitle)}.oxs`,
            types: filePicker.filters.oxs,
            id: filePicker.ids.pattern,
          });
          if (!handle) return;

          await patternFileStore.exportPattern(patternStore.pattern.id, "oxs", handle);
        },
      },
      "file-export-pdf": {
        label: "PDF",
        toolbarIcon: "export-pdf",
        toolbarLabel: fluent.$t("toolbar-export-pdf"),
        shortcut: "Control+E",
        disabled: noPattern,
        async onSelect() {
          // Shortcuts work even for disabled items.
          if (patternStore.pattern.isNil) return;
          await selectionStore.commitPending();
          modals.pdfExportModal.open();
        },
      },
      "file-export-image": {
        label: fluent.$t("app-menu-file-export-image"),
        toolbarIcon: "export-image",
        toolbarLabel: fluent.$t("toolbar-export-image"),
        disabled: noPattern,
        async onSelect() {
          // The floating selection isn't a part of the pattern until it's placed.
          await selectionStore.placeFloating();
          modals.patternImageModal.open();
        },
      },

      "pattern-info": {
        label: fluent.$t("pattern-info"),
        toolbarIcon: "info",
        disabled: noPattern,
        onSelect() {
          const { info, pdf, id } = patternStore.pattern;
          const tabTitle = patternFileStore.openedPatterns.find((p) => p.id === id)?.title;
          const { meta, suggested } = suggestPatternMeta(readPatternMeta(pdf.files), tabTitle, info.title);
          const patternImages = Object.fromEntries(
            PATTERN_IMAGE_KINDS.map((kind) => {
              const asset = meta[kind] ? pdf.files.find((file) => file.fileName === meta[kind]) : undefined;
              return [kind, asset ? { name: asset.fileName, content: asset.content } : null];
            }),
          );
          modals.patternInfoModal.open({
            patternInfo: info,
            patternMeta: meta,
            patternImages,
            suggested,
            async onSave(patternInfo, patternMeta, images) {
              if (!isEqual(patternInfo, patternStore.pattern.info)) await patternStore.updatePatternInfo(patternInfo);
              if (patternMeta) await patternStore.updatePatternMeta(patternMeta, images);
            },
          });
        },
      },
      "pattern-fabric": {
        label: fluent.$t("fabric-properties"),
        toolbarIcon: "fabric",
        disabled: noPattern,
        onSelect() {
          modals.fabricModal.open({
            fabric: patternStore.pattern.fabric,
            mode: "edit",
            onSave: patternStore.updateFabric,
          });
        },
      },
      "pattern-grid": {
        label: fluent.$t("grid-properties"),
        toolbarIcon: "grid",
        disabled: noPattern,
        onSelect() {
          modals.gridModal.open({
            grid: patternStore.pattern.grid,
            onSave: patternStore.updateGrid,
          });
        },
      },
      "pattern-floss-usage": {
        label: fluent.$t("floss-usage"),
        toolbarIcon: "floss-usage",
        disabled: noPattern,
        onSelect() {
          modals.flossUsageModal.open({ pattern: patternStore.pattern });
        },
      },
      "pattern-color-correction": {
        label: fluent.$t("color-correction"),
        toolbarIcon: "tune",
        shortcut: "Alt+C",
        disabled: noPattern,
        checked: colorCorrectionStore.open,
        onSelect: () => colorCorrectionStore.toggle(),
      },
      "pattern-fabric-colors": {
        label: fluent.$t("fabric-colors"),
        toolbarIcon: "fabric-colors",
        async onSelect() {
          const colors = deserializeFabricColors(await files.loadFabricColors());
          modals.fabricColorsModal.open({ colors });
        },
      },

      // `Control+A` and `Escape` are handled separately (see `handleSelectionKeys` in the application header),
      // so they keep working in inputs and dialogs.
      "selection-select-all": {
        label: fluent.$t("selection-select-all"),
        toolbarIcon: "select-all",
        toolbarShortcut: "Control+A",
        disabled: noPattern,
        onSelect: () => selectionStore.selectAll(),
      },
      "selection-deselect": {
        label: fluent.$t("selection-deselect"),
        icon: "select-off",
        toolbarIcon: "select-off",
        toolbarShortcut: "Escape",
        disabled: noSelection,
        onSelect: () => selectionStore.clear(),
      },
      "selection-invert": {
        label: fluent.$t("selection-invert"),
        icon: "select-inverse",
        toolbarIcon: "select-inverse",
        shortcut: "Alt+I",
        disabled: noPattern,
        onSelect: () => selectionStore.invert(),
      },
      "selection-delete": {
        label: fluent.$t("selection-delete"),
        icon: "trash",
        toolbarIcon: "trash",
        shortcut: "Delete",
        disabled: noSelection,
        onSelect: () => selectionStore.deleteSelected(),
      },
      "selection-flip-horizontal": {
        label: fluent.$t("selection-flip-horizontal"),
        icon: "flip-horizontal",
        toolbarIcon: "flip-horizontal",
        shortcut: "Alt+H",
        disabled: noSelection,
        onSelect: () => selectionStore.flip("horizontal"),
      },
      "selection-flip-vertical": {
        label: fluent.$t("selection-flip-vertical"),
        icon: "flip-vertical",
        toolbarIcon: "flip-vertical",
        shortcut: "Alt+V",
        disabled: noSelection,
        onSelect: () => selectionStore.flip("vertical"),
      },
      "selection-rotate": {
        label: fluent.$t("selection-rotate"),
        icon: "rotate-right",
        toolbarIcon: "rotate-right",
        shortcut: "Alt+R",
        disabled: noSelection,
        onSelect: () => selectionStore.rotate(),
      },
      "selection-fill": {
        label: fluent.$t("selection-fill"),
        icon: "fill",
        // The bucket tool next to it has the "fill" icon.
        toolbarIcon: "select-fill",
        shortcut: "Alt+F",
        disabled: noSelection || editorStateStore.selectedPaletteItemIndex === undefined,
        onSelect: () => selectionStore.fill(),
      },
      // `Control+C/X/V` are handled separately (see `handleSelectionKeys`), so they keep working in text fields.
      "selection-copy": {
        label: fluent.$t("selection-copy"),
        icon: "content-copy",
        toolbarIcon: "content-copy",
        toolbarShortcut: "Control+C",
        disabled: noSelection,
        onSelect: () => selectionStore.copy(),
      },
      "selection-cut": {
        label: fluent.$t("selection-cut"),
        icon: "content-cut",
        toolbarIcon: "content-cut",
        toolbarShortcut: "Control+X",
        disabled: noSelection,
        onSelect: () => selectionStore.cut(),
      },
      "selection-paste": {
        label: fluent.$t("selection-paste"),
        icon: "content-paste",
        toolbarIcon: "content-paste",
        toolbarShortcut: "Control+V",
        disabled: !selectionStore.hasClipboard,
        onSelect: () => selectionStore.paste(),
      },

      "window-layout-single": {
        label: fluent.$t("app-menu-window-layout-single"),
        toolbarIcon: "layout-single",
        toolbarLabel: fluent.$t("toolbar-layout-single"),
        ...layoutAction(WorkspaceLayout.Single),
      },
      "window-layout-columns": {
        label: fluent.$t("app-menu-window-layout-columns"),
        toolbarIcon: "layout-columns",
        toolbarLabel: fluent.$t("toolbar-layout-columns"),
        ...layoutAction(WorkspaceLayout.Columns),
      },
      "window-layout-rows": {
        label: fluent.$t("app-menu-window-layout-rows"),
        toolbarIcon: "layout-rows",
        toolbarLabel: fluent.$t("toolbar-layout-rows"),
        ...layoutAction(WorkspaceLayout.Rows),
      },
      "window-new": {
        label: fluent.$t("app-menu-file-new-window"),
        toolbarIcon: "window-new",
        shortcut: "Control+Shift+N",
        onSelect: () => openWindow(),
      },
      "window-move-pattern": {
        label: fluent.$t("app-menu-file-move-to-new-window"),
        toolbarIcon: "window-move",
        disabled: noPattern,
        onSelect: () => patternFileStore.moveToNewWindow(patternStore.pattern.id),
      },
    } satisfies Record<string, AppAction>;
  });

  return { actions };
}

export type AppActionId = keyof ReturnType<typeof useAppActions>["actions"]["value"];
