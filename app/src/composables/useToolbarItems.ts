import type { ToolSelectItem } from "@embroiderly/ui";

import { cloneDeep, isEqual, mapValues } from "es-toolkit";
import { computed, toRaw } from "vue";

import {
  DEFAULT_TOOLBAR_LAYOUT,
  QUICK_ACCESS_GROUP,
  customGroupNumber,
  insertBefore,
  moveToolbarGroup,
  moveToolbarItem,
  newCustomGroupId,
  normalizeToolbarItems,
  normalizeToolbarLayout,
} from "~/lib/toolbar-layout.ts";
import type { ToolbarArrangement, ToolbarDock, ToolbarPosition } from "~/lib/toolbar-layout.ts";
import type { PatternEditorTool } from "~/lib/tools/";
import { useSettingsStore } from "~/settings/";
import { useEditorStateStore } from "~/stores/";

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
  /** Whether the user has hidden the whole group. */
  hidden?: boolean;
}

/** Buttons of the toolbar and their visibility. */
export function useToolbarItems() {
  const { fluent } = useI18n();
  const settingsStore = useSettingsStore();
  const editorStateStore = useEditorStateStore();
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

  /** All buttons in their default groups. */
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

  const itemsById = computed(
    () => new Map(groups.value.flatMap((group) => group.items).map((item) => [item.id, item])),
  );

  /** The buttons chosen by the user. They are also shown in their own groups, unless hidden there. */
  const quickAccess = computed<ToolbarGroup>(() => {
    return {
      id: QUICK_ACCESS_GROUP,
      label: fluent.$t("toolbar-quick-access"),
      hidden: isHidden(QUICK_ACCESS_GROUP),
      items: settingsStore.toolbar.quickItems.flatMap((id) => {
        const item = itemsById.value.get(id);
        return item ? [{ ...item, hidden: false }] : [];
      }),
    };
  });

  /** Tools of the quick access group. Actions are left out, so turning the wheel never runs them. */
  const quickTools = computed(() =>
    quickAccess.value.items
      .filter((item) => "tools" in item)
      .map((item) => {
        const recent = editorStateStore.recentTools.find((tool) => item.tools.some(({ value }) => value === tool));
        const variant = item.tools.find(({ value }) => value === recent) ?? item.tools[0]!;
        const tool = variant.value as PatternEditorTool;
        return {
          id: item.id,
          icon: variant.icon,
          label: variant.label,
          colored: item.colored,
          tool,
          selected: tool === editorStateStore.selectedTool,
        };
      }),
  );

  /** Selects the next or the previous tool of the quick access group, going around its ends. */
  function stepQuickTool(step: 1 | -1) {
    const items = quickTools.value;
    if (!items.length) return;
    const index = items.findIndex((item) => item.selected);
    const next = index === -1 ? (step === 1 ? 0 : items.length - 1) : (index + step + items.length) % items.length;
    editorStateStore.selectedTool = items[next]!.tool;
  }

  const isQuickItem = (id: string) => settingsStore.toolbar.quickItems.includes(id);

  /** Puts a button in the quick access group: before the given one or at the end. */
  function placeQuickItem(id: string, before?: string) {
    settingsStore.toolbar.quickItems = insertBefore(settingsStore.toolbar.quickItems, id, before);
    // Show where the button has been added.
    if (isHidden(QUICK_ACCESS_GROUP)) toggleItem(QUICK_ACCESS_GROUP);
  }

  function removeQuickItem(id: string) {
    settingsStore.toolbar.quickItems = settingsStore.toolbar.quickItems.filter((item) => item !== id);
  }

  /** Adds a button to the quick access group or removes it from there. */
  function toggleQuickItem(id: string) {
    if (isQuickItem(id)) removeQuickItem(id);
    else placeQuickItem(id);
  }

  const hasHiddenItems = computed(
    () => quickAccess.value.hidden || groups.value.some((group) => group.items.some((item) => item.hidden)),
  );

  /** Shows a hidden button or hides a visible one. */
  function toggleItem(id: string) {
    const hidden = settingsStore.toolbar.hiddenItems;
    settingsStore.toolbar.hiddenItems = isHidden(id) ? hidden.filter((item) => item !== id) : [...hidden, id];
  }

  function showAllItems() {
    settingsStore.toolbar.hiddenItems = [];
  }

  const defaultItems = computed(() =>
    Object.fromEntries(groups.value.map((group) => [group.id, group.items.map(({ id }) => id)])),
  );
  /** Buttons of every group as arranged by the user. */
  const groupItems = computed(() => normalizeToolbarItems(settingsStore.toolbar.items, defaultItems.value));
  const layout = computed(() =>
    normalizeToolbarLayout(
      settingsStore.toolbar.layout,
      Object.keys(groupItems.value).filter((id) => customGroupNumber(id) !== undefined),
    ),
  );

  /** Groups in every lane of every dock. */
  const docks = computed(() => {
    const labels = new Map(groups.value.map((group) => [group.id, group.label]));
    const getGroup = (id: string): ToolbarGroup => {
      if (id === QUICK_ACCESS_GROUP) return quickAccess.value;
      const label = labels.get(id) ?? fluent.$t("toolbar-custom-group", { number: customGroupNumber(id)! });
      return { id, label, items: groupItems.value[id]!.map((item) => itemsById.value.get(item)!) };
    };
    return mapValues(layout.value, (lanes) => lanes.map((lane) => lane.map((id) => getGroup(id)))) as Record<
      ToolbarDock,
      ToolbarGroup[][]
    >;
  });

  /** Moves a group and changes the empty space before the given groups. */
  function moveGroup(id: string, to: ToolbarPosition, gaps: Record<string, number>) {
    const { toolbar } = settingsStore;
    toolbar.layout = moveToolbarGroup(layout.value, id, to);
    toolbar.gaps = { ...toolbar.gaps, ...gaps };
  }

  /** Moves a button to a group: before the given button or to the end. */
  function moveItem(id: string, group: string, before?: string) {
    settingsStore.toolbar.items = moveToolbarItem(groupItems.value, id, group, before);
  }

  /** Moves a button to a new group. The gap of the new group is passed under the ID of the button. */
  function moveItemToNewGroup(id: string, to: ToolbarPosition, { [id]: gap = 0, ...gaps }: Record<string, number>) {
    const group = newCustomGroupId(groupItems.value);
    moveGroup(group, to, { ...gaps, [group]: gap });
    moveItem(id, group);
  }

  /** The current arrangement without meaningless differences, so it can be compared. */
  const arrangement = computed<ToolbarArrangement>(() => ({
    layout: layout.value,
    items: groupItems.value,
    // Groups of the user which no longer exist may still have gaps.
    gaps: Object.fromEntries(
      Object.values(layout.value)
        .flat(2)
        .flatMap((id) => (settingsStore.toolbar.gaps[id] ? [[id, settingsStore.toolbar.gaps[id]]] : [])),
    ),
    quickItems: settingsStore.toolbar.quickItems,
  }));

  const isDefaultLayout = computed(() => {
    const { layout, items, gaps } = arrangement.value;
    return isEqual(layout, DEFAULT_TOOLBAR_LAYOUT) && isEqual(items, defaultItems.value) && isEqual(gaps, {});
  });
  const hasSavedLayout = computed(() => !!settingsStore.toolbar.saved);
  /** Whether the current arrangement is the saved one. */
  const isSavedLayout = computed(() => isEqual(arrangement.value, toRaw(settingsStore.toolbar.saved)));

  function resetLayout() {
    Object.assign(settingsStore.toolbar, { layout: normalizeToolbarLayout(), items: {}, gaps: {} });
  }

  function saveLayout() {
    settingsStore.toolbar.saved = cloneDeep(arrangement.value);
  }

  function restoreLayout() {
    const { saved } = settingsStore.toolbar;
    if (saved) Object.assign(settingsStore.toolbar, cloneDeep(toRaw(saved)));
  }

  return {
    groups,
    quickAccess,
    quickTools,
    stepQuickTool,
    isQuickItem,
    toggleQuickItem,
    placeQuickItem,
    removeQuickItem,
    docks,
    moveGroup,
    moveItem,
    moveItemToNewGroup,
    isDefaultLayout,
    hasSavedLayout,
    isSavedLayout,
    resetLayout,
    saveLayout,
    restoreLayout,
    hasHiddenItems,
    toggleItem,
    showAllItems,
  };
}
