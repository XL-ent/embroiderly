import type { ToolSelectItem } from "@embroiderly/ui";

import { isEqual } from "es-toolkit";
import { computed } from "vue";

import {
  DEFAULT_TOOLBAR_LAYOUT,
  TOOLBAR_DOCKS,
  moveToolbarGroup,
  normalizeToolbarLayout,
} from "~/lib/toolbar-layout.ts";
import type { ToolbarDock, ToolbarPosition } from "~/lib/toolbar-layout.ts";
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
  /** The ID under which the group's position is stored. Every group must be in the default layout. */
  id: string;
  label: string;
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
        items: [
          toolItem("tool-eraser", t.eraser.value),
          toolItem("tool-cursor", t.cursor.value),
          toolItem("tool-eyedropper", t.eyedropper.value),
          toolItem("tool-bucket", t.bucket.value, { colored }),
          toolItem("tool-selection", t.selectRectangle.value),
          toolItem("tool-select-lasso", t.selectLasso.value),
          toolItem("tool-select-magic-wand", t.selectMagicWand.value),
          toolItem("tool-move", t.move.value),
        ],
      },
      {
        id: "file",
        label: fluent.$t("app-menu-file"),
        items: actionItems(
          "file-create",
          "file-open",
          "file-save",
          "file-save-as",
          "file-import-image",
          "file-export-oxs",
          "file-export-pdf",
          "file-export-image",
        ),
      },
      {
        id: "pattern",
        label: fluent.$t("app-menu-pattern"),
        items: actionItems(
          "pattern-info",
          "pattern-fabric",
          "pattern-grid",
          "pattern-floss-usage",
          "pattern-color-correction",
          "pattern-fabric-colors",
        ),
      },
      {
        id: "selection",
        label: fluent.$t("app-menu-selection"),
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

  const layout = computed(() => normalizeToolbarLayout(settingsStore.toolbar.layout));

  /** Groups in every lane of every dock. */
  const docks = computed(() => {
    const byId = new Map(groups.value.map((group) => [group.id, group]));
    return Object.fromEntries(
      TOOLBAR_DOCKS.map((dock) => [dock, layout.value[dock].map((lane) => lane.map((id) => byId.get(id)!))]),
    ) as Record<ToolbarDock, ToolbarGroup[][]>;
  });

  const isDefaultLayout = computed(() => isEqual(layout.value, DEFAULT_TOOLBAR_LAYOUT));

  function moveGroup(id: string, to: ToolbarPosition) {
    settingsStore.toolbar.layout = moveToolbarGroup(layout.value, id, to);
  }

  function resetLayout() {
    settingsStore.toolbar.layout = normalizeToolbarLayout();
  }

  return { groups, docks, isDefaultLayout, moveGroup, resetLayout, hasHiddenItems, toggleItem, showAllItems };
}
