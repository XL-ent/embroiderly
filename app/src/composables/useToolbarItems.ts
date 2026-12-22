import type { ToolSelectItem } from "@embroiderly/ui";

import { computed } from "vue";

import { useSettingsStore } from "~/settings/";

import { useAppActions } from "./useAppActions.ts";
import type { AppAction, AppActionId } from "./useAppActions.ts";
import { useI18n } from "./useI18n.ts";
import { useToolItems } from "./useToolItems.ts";

interface ToolbarItemBase {
  /** The ID under which the button's visibility is stored. Don't change IDs of existing buttons. */
  id: string;
  icon: string;
  label: string;
  /** Whether the user has hidden the button. */
  hidden: boolean;
}

/** A button which selects a drawing tool. */
export interface ToolbarToolItem extends ToolbarItemBase {
  tools: ToolSelectItem[];
  /** Whether the selected tool is shown in the selected palette color. */
  colored: boolean;
}

/** A button which runs an action of the application menu. */
export interface ToolbarActionItem extends ToolbarItemBase {
  action: AppAction;
}

export type ToolbarItem = ToolbarToolItem | ToolbarActionItem;

export interface ToolbarGroup {
  id: string;
  label: string;
  /** The toolbar column. Groups are split so that both columns are about the same height. */
  column: 0 | 1;
  items: ToolbarItem[];
}

/** Buttons of the toolbar and their visibility. */
export function useToolbarItems() {
  const { fluent } = useI18n();
  const settingsStore = useSettingsStore();
  const { actions } = useAppActions();
  const toolItems = useToolItems();

  const isHidden = (id: string) => settingsStore.toolbar.hiddenItems.includes(id);

  function toolItem(id: string, tools: ToolSelectItem[], options?: { label?: string; colored?: boolean }) {
    const { icon, label } = tools[0]!;
    return {
      id,
      icon,
      label: options?.label ?? label,
      hidden: isHidden(id),
      tools,
      colored: options?.colored ?? false,
    } satisfies ToolbarToolItem;
  }

  function actionItem(id: AppActionId): ToolbarActionItem {
    const action: AppAction = actions.value[id];
    return { id, icon: action.toolbarIcon, label: action.toolbarLabel ?? action.label, hidden: isHidden(id), action };
  }

  const actionItems = (...ids: AppActionId[]) => ids.map((id) => actionItem(id));

  const groups = computed<ToolbarGroup[]>(() => {
    const t = toolItems;
    const colored = true;
    const windowActions: AppActionId[] = ["window-layout-single", "window-layout-columns", "window-layout-rows"];
    if (__TAURI__) windowActions.push("window-new", "window-move-pattern");

    return [
      {
        id: "stitches",
        label: fluent.$t("toolbar-stitches"),
        column: 0,
        items: [
          toolItem("tool-full", t.fullstitches.value, { colored }),
          toolItem("tool-petite", t.petitestitches.value, { colored }),
          toolItem("tool-half", t.halfstitches.value, { colored }),
          toolItem("tool-quarter", t.quarterstitches.value, { colored }),
          toolItem("tool-line", t.linestitches.value, { colored, label: fluent.$t("stitch-line") }),
          toolItem("tool-node", t.nodestitches.value, { colored, label: fluent.$t("stitch-node") }),
        ],
      },
      {
        id: "tools",
        label: fluent.$t("app-menu-tools"),
        column: 0,
        items: [
          toolItem("tool-eraser", t.eraser.value),
          toolItem("tool-cursor", t.cursor.value),
          toolItem("tool-eyedropper", t.eyedropper.value),
          toolItem("tool-bucket", t.bucket.value, { colored }),
          toolItem("tool-selection", t.selection.value, { label: fluent.$t("toolbar-selection-tools") }),
          toolItem("tool-move", t.move.value),
        ],
      },
      {
        id: "file",
        label: fluent.$t("app-menu-file"),
        column: 0,
        items: actionItems(
          "file-create",
          "file-open",
          "file-save",
          "file-save-as",
          "file-import-image",
          "file-export-oxs",
          "file-export-pdf",
        ),
      },
      {
        id: "pattern",
        label: fluent.$t("app-menu-pattern"),
        column: 1,
        items: actionItems(
          "pattern-info",
          "pattern-fabric",
          "pattern-grid",
          "pattern-floss-usage",
          "pattern-fabric-colors",
        ),
      },
      {
        id: "selection",
        label: fluent.$t("app-menu-selection"),
        column: 1,
        items: actionItems(
          "selection-select-all",
          "selection-deselect",
          "selection-invert",
          "selection-copy",
          "selection-cut",
          "selection-paste",
          "selection-flip-horizontal",
          "selection-flip-vertical",
          "selection-rotate",
          "selection-fill",
          "selection-delete",
        ),
      },
      {
        id: "window",
        label: fluent.$t("app-menu-window"),
        column: 1,
        items: actionItems(...windowActions),
      },
    ];
  });

  const hasHiddenItems = computed(() => groups.value.some((group) => group.items.some((item) => item.hidden)));

  /** Shows a hidden button or hides a visible one. */
  function toggleItem(id: string) {
    const hidden = settingsStore.toolbar.hiddenItems;
    settingsStore.toolbar.hiddenItems = isHidden(id) ? hidden.filter((item) => item !== id) : [...hidden, id];
  }

  function showAllItems() {
    settingsStore.toolbar.hiddenItems = [];
  }

  return { groups, hasHiddenItems, toggleItem, showAllItems };
}
