<script setup lang="ts">
import {
  Button,
  ButtonIcon,
  ContextMenu,
  DropdownMenu,
  Icon,
  Menubar,
  Separator,
  Tabs,
  useConfirm,
  useShortcuts,
} from "@embroiderly/ui";
import type { ContextMenuItem, DropdownMenuItem, MenubarMenu } from "@embroiderly/ui";
import { invoke } from "@tauri-apps/api/core";
import { resolveResource } from "@tauri-apps/api/path";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { openPath } from "@tauri-apps/plugin-opener";

import { useEventListener, useMediaQuery } from "@vueuse/core";
import { isEqual } from "es-toolkit";
import { computed, ref, shallowRef } from "vue";

import { useEditor, useEditorModals, useFilePicker, useI18n } from "~/composables/";
import { useTour } from "~/composables/core/";
import { Fabric, deserializeFabricColors } from "~/lib/pattern/";
import { PATTERN_IMAGE_KINDS, readPatternMeta, suggestPatternMeta } from "~/pdf-export/lib/meta/";
import { useSettingsStore } from "~/settings/";
import {
  WorkspaceLayout,
  useEditorStateStore,
  usePatternFileStore,
  usePatternStore,
  useSelectionStore,
} from "~/stores/";
import { getSystemInfo } from "~/utils/system.ts";
import { isMainWindow, openWindow } from "~/utils/windows.ts";

import WindowControls from "./WindowControls.vue";

const confirm = useConfirm();
const tour = useTour();
const { fluent } = useI18n();

const modals = useEditorModals();
const { files } = useEditor();
const filePicker = useFilePicker();

const patternStore = usePatternStore();
const patternFileStore = usePatternFileStore();
const settingsStore = useSettingsStore();
const editorStateStore = useEditorStateStore();
const selectionStore = useSelectionStore();

// This variable is needed for the conditional component rendering.
// We must declare it in the setup function, since template doesn't have access to global variables.
const isTauri = __TAURI__;

const appMenu = computed(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fileItems: any[][] = [
    [
      {
        label: fluent.$t("app-menu-file-create"),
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
      {
        label: fluent.$t("app-menu-file-open"),
        shortcut: "Control+O",
        async onSelect() {
          const patternId = await patternFileStore.openPattern();
          if (patternId) patternFileStore.switchPattern(patternId);
        },
      },
    ],
    [
      {
        label: fluent.$t("app-menu-file-save"),
        shortcut: "Control+S",
        disabled: patternStore.pattern.isNil,
        onSelect: () => patternFileStore.savePattern(patternStore.pattern.id),
      },
      {
        label: fluent.$t("app-menu-file-save-as"),
        shortcut: "Control+Shift+S",
        disabled: patternStore.pattern.isNil,
        onSelect: () => patternFileStore.savePattern(patternStore.pattern.id, true),
      },
    ],
    [
      {
        label: fluent.$t("app-menu-file-import"),
        children: [
          [
            {
              label: fluent.$t("app-menu-file-import-image"),
              async onSelect() {
                const patternBytes = await modals.imageImportModal.open().result;
                if (patternBytes) {
                  const patternId = await patternFileStore.addPattern(patternBytes);
                  patternFileStore.switchPattern(patternId);
                }
              },
            },
          ],
        ],
      },
      {
        label: fluent.$t("app-menu-file-export"),
        disabled: patternStore.pattern.isNil,
        children: [
          [
            {
              label: "OXS",
              async onSelect() {
                const handle = await filePicker.save({
                  suggestedName: `${patternStore.pattern.info.title}.oxs`,
                  types: filePicker.filters.oxs,
                  id: filePicker.ids.pattern,
                });
                if (!handle) return;

                await patternFileStore.exportPattern(patternStore.pattern.id, "oxs", handle);
              },
            },
            {
              label: "PDF",
              onSelect() {
                modals.pdfExportModal.open();
              },
            },
          ],
        ],
      },
    ],
    [
      {
        label: fluent.$t("app-menu-file-close"),
        shortcut: "Control+W",
        disabled: patternStore.pattern.isNil,
        onSelect: () => patternFileStore.closePattern(patternStore.pattern.id),
      },
    ],
  ];

  if (__TAURI__) {
    fileItems.splice(fileItems.length - 1, 0, [
      {
        label: fluent.$t("app-menu-file-new-window"),
        shortcut: "Control+Shift+N",
        onSelect: () => openWindow(),
      },
      {
        label: fluent.$t("app-menu-file-move-to-new-window"),
        disabled: patternStore.pattern.isNil,
        onSelect: () => patternFileStore.moveToNewWindow(patternStore.pattern.id),
      },
    ]);
  }

  if (settingsStore.other.showOpenDemoPatternOption) {
    fileItems[0]!.push({
      label: fluent.$t("app-menu-file-open-demo"),
      children: [
        [
          {
            label: fluent.$t("demo-pattern-piggies"),
            async onSelect() {
              const id = await patternFileStore.openPattern({ demo: "Piggies.oxs" });
              if (id) patternFileStore.switchPattern(id);
            },
          },
          {
            label: fluent.$t("demo-pattern-festive-capy"),
            async onSelect() {
              const id = await patternFileStore.openPattern({ demo: "Festive Capy.oxs" });
              if (id) patternFileStore.switchPattern(id);
            },
          },
          {
            label: fluent.$t("demo-pattern-pumpkin-cupcake"),
            async onSelect() {
              const id = await patternFileStore.openPattern({ demo: "Pumpkin Cupcake.oxs" });
              if (id) patternFileStore.switchPattern(id);
            },
          },
          {
            label: fluent.$t("demo-pattern-whisper-of-the-board"),
            async onSelect() {
              const id = await patternFileStore.openPattern({ demo: "The Whisper of the Board.xsd" });
              if (id) patternFileStore.switchPattern(id);
            },
          },
        ],
      ],
    });
  }

  if (__TAURI__) {
    fileItems.push([
      {
        // Additional windows close on their own, while closing the main window is perceived as quitting the app.
        label: isMainWindow() ? fluent.$t("app-menu-file-quit") : fluent.$t("app-menu-file-close-window"),
        shortcut: "Control+Q",
        onSelect: () => getCurrentWebviewWindow().close(),
      },
    ]);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const patternItems: any[][] = [
    [
      {
        label: fluent.$t("pattern-info"),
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
      {
        label: fluent.$t("fabric-properties"),
        onSelect() {
          modals.fabricModal.open({
            fabric: patternStore.pattern.fabric,
            mode: "edit",
            onSave: patternStore.updateFabric,
          });
        },
      },
      {
        label: fluent.$t("grid-properties"),
        onSelect() {
          modals.gridModal.open({
            grid: patternStore.pattern.grid,
            onSave: patternStore.updateGrid,
          });
        },
      },
    ],
    [
      {
        label: fluent.$t("floss-usage"),
        onSelect() {
          modals.flossUsageModal.open({ pattern: patternStore.pattern });
        },
      },
    ],
  ];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const toolsItems: any[][] = [
    [
      {
        label: fluent.$t("fabric-colors"),
        onSelect: async () => {
          const colors = deserializeFabricColors(await files.loadFabricColors());
          modals.fabricColorsModal.open({ colors });
        },
      },
    ],
  ];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const helpItems: any[][] = [
    [{ label: fluent.$t("app-menu-help-about"), onSelect: showSystemInfo }],
    [
      {
        label: fluent.$t("tour-start"),
        async onSelect() {
          if (patternStore.pattern.isNil) {
            patternFileStore.switchPattern(await patternFileStore.createPattern(new Fabric()));
          }
          void tour.restart();
        },
      },
    ],
    [
      __TAURI__
        ? {
            label: fluent.$t("app-menu-help-guide"),
            async onSelect() {
              const documentPath = await resolveResource(`help/embroiderly.${settingsStore.ui.language}.pdf`);
              await openPath(documentPath);
            },
          }
        : {
            type: "link",
            label: fluent.$t("app-menu-help-guide"),
            href: "https://docs.embroiderly.niusia.me",
            target: "_blank",
          },
      ...(__TAURI__
        ? [
            {
              label: fluent.$t("app-menu-help-open-logs"),
              onSelect: () => invoke("open_log_dir"),
            },
          ]
        : []),
      {
        type: "link",
        label: fluent.$t("app-menu-help-license"),
        href: "https://github.com/embroidery-space/embroiderly/blob/main/LICENSE",
        target: "_blank",
      },
    ],
  ];

  const layoutItem = (layout: WorkspaceLayout, label: string) => ({
    type: "checkbox",
    label,
    checked: editorStateStore.workspaceLayout === layout,
    onSelect: () => (editorStateStore.workspaceLayout = layout),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const windowItems: any[][] = [
    [
      layoutItem(WorkspaceLayout.Single, fluent.$t("app-menu-window-layout-single")),
      layoutItem(WorkspaceLayout.Columns, fluent.$t("app-menu-window-layout-columns")),
      layoutItem(WorkspaceLayout.Rows, fluent.$t("app-menu-window-layout-rows")),
    ],
  ];

  // The menu is always shown, so its shortcuts are registered even if no pattern is open on start.
  // Its actions do nothing without a pattern or a selection.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const selectionItems: any[][] = [
    [
      // `Control+A` and `Escape` are handled separately (see `handleSelectionKeys`), so they keep working in inputs and dialogs.
      { label: fluent.$t("selection-select-all"), onSelect: () => selectionStore.selectAll() },
      {
        label: fluent.$t("selection-deselect"),
        icon: "select-off",
        disabled: !selectionStore.hasSelection,
        onSelect: () => selectionStore.clear(),
      },
      {
        label: fluent.$t("selection-invert"),
        icon: "select-inverse",
        shortcut: "Alt+I",
        onSelect: () => selectionStore.invert(),
      },
    ],
    [
      {
        label: fluent.$t("selection-delete"),
        icon: "trash",
        shortcut: "Delete",
        disabled: !selectionStore.hasSelection,
        onSelect: () => selectionStore.deleteSelected(),
      },
      {
        label: fluent.$t("selection-flip-horizontal"),
        icon: "flip-horizontal",
        shortcut: "Alt+H",
        disabled: !selectionStore.hasSelection,
        onSelect: () => selectionStore.flip("horizontal"),
      },
      {
        label: fluent.$t("selection-flip-vertical"),
        icon: "flip-vertical",
        shortcut: "Alt+V",
        disabled: !selectionStore.hasSelection,
        onSelect: () => selectionStore.flip("vertical"),
      },
      {
        label: fluent.$t("selection-rotate"),
        icon: "rotate-right",
        shortcut: "Alt+R",
        disabled: !selectionStore.hasSelection,
        onSelect: () => selectionStore.rotate(),
      },
      {
        label: fluent.$t("selection-fill"),
        icon: "fill",
        shortcut: "Alt+F",
        disabled: !selectionStore.hasSelection || editorStateStore.selectedPaletteItemIndex === undefined,
        onSelect: () => selectionStore.fill(),
      },
    ],
    [
      // `Control+C/X/V` are handled separately (see `handleSelectionKeys`), so they keep working in text fields.
      {
        label: fluent.$t("selection-copy"),
        icon: "content-copy",
        disabled: !selectionStore.hasSelection,
        onSelect: () => selectionStore.copy(),
      },
      {
        label: fluent.$t("selection-cut"),
        icon: "content-cut",
        disabled: !selectionStore.hasSelection,
        onSelect: () => selectionStore.cut(),
      },
      {
        label: fluent.$t("selection-paste"),
        icon: "content-paste",
        disabled: !selectionStore.hasClipboard,
        onSelect: () => selectionStore.paste(),
      },
    ],
  ];

  const desktopMenubarMenus: MenubarMenu[] = [
    { label: fluent.$t("app-menu-file"), items: fileItems },
    { label: fluent.$t("app-menu-pattern"), hidden: patternStore.pattern.isNil, items: patternItems },
    { label: fluent.$t("app-menu-selection"), items: selectionItems },
    { label: fluent.$t("app-menu-tools"), items: toolsItems },
    { label: fluent.$t("app-menu-window"), items: windowItems },
    { label: fluent.$t("app-menu-help"), items: helpItems },
  ];

  const mobileDropdownMenuItems: DropdownMenuItem[][] = [
    [
      { label: fluent.$t("app-menu-file"), children: fileItems as DropdownMenuItem[][] },
      ...(patternStore.pattern.isNil
        ? []
        : [{ label: fluent.$t("app-menu-pattern"), children: patternItems as DropdownMenuItem[][] }]),
      { label: fluent.$t("app-menu-selection"), children: selectionItems as DropdownMenuItem[][] },
      { label: fluent.$t("app-menu-tools"), children: toolsItems as DropdownMenuItem[][] },
      { label: fluent.$t("app-menu-window"), children: windowItems as DropdownMenuItem[][] },
      { label: fluent.$t("app-menu-help"), children: helpItems as DropdownMenuItem[][] },
    ],
  ];

  return { desktopMenubarMenus, mobileDropdownMenuItems };
});

const manageOptions = computed<DropdownMenuItem[][]>(() => [
  [{ label: fluent.$t("settings"), shortcut: "Control+,", onSelect: () => settingsStore.openSettingsModal() }],
  ...(__TAURI__
    ? []
    : [[{ label: fluent.$t("updater-check-for-updates"), onSelect: () => settingsStore.checkForUpdates() }]]),
]);

/** The ID of the pattern whose tab was right-clicked last. */
const tabContextMenuTarget = shallowRef<string>();
function handleTabsContextMenu(event: MouseEvent) {
  const tab = (event.target as HTMLElement).closest('[role="tab"]');
  const tabs = [...(event.currentTarget as HTMLElement).querySelectorAll('[role="tab"]')];
  tabContextMenuTarget.value = tab ? patternFileStore.openedPatterns[tabs.indexOf(tab)]?.id : undefined;
}

const tabContextMenuOptions = computed<ContextMenuItem[][]>(() => {
  const target = tabContextMenuTarget.value;
  return [
    [
      {
        label: fluent.$t("app-menu-file-move-to-new-window"),
        disabled: !target,
        onSelect: () => {
          if (target) void patternFileStore.moveToNewWindow(target);
        },
      },
      { label: fluent.$t("app-menu-file-new-window"), onSelect: () => openWindow() },
    ],
    [
      {
        label: fluent.$t("app-menu-file-close"),
        disabled: !target,
        onSelect: () => {
          if (target) void patternFileStore.closePattern(target);
        },
      },
    ],
  ];
});

// Matches Tailwind's `lg` breakpoint (1024px).
const isLargeScreen = useMediaQuery("(min-width: 64rem)");

const isFullscreen = ref(!!document.fullscreenElement);
document.addEventListener("fullscreenchange", () => {
  isFullscreen.value = !!document.fullscreenElement;
});

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
}

async function showSystemInfo() {
  // @ts-expect-error Ignore the lack of index signature of the system info object.
  const systemInfo = fluent.$ta("system-info", await getSystemInfo());
  const { title, description } = systemInfo as { title: string; description: string };

  const accepted = await confirm.open({
    title,
    description,
    yesButton: { label: fluent.$t("modal-copy") },
    noButton: { label: fluent.$t("modal-close") },
  }).result;
  if (accepted) await navigator.clipboard.writeText(description);
}

/**
 * Selection keys which have their own meaning in text fields and dialogs, so they are handled only outside them:
 * `Control+A` selects the whole pattern, `Escape` drops the selection, `Control+C/X/V` copy, cut and paste,
 * arrows move the selected crosses by one cell.
 */
function handleSelectionKeys(e: KeyboardEvent) {
  if (e.defaultPrevented || patternStore.pattern.isNil) return;
  const target = e.target as HTMLElement | null;
  if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
  if (document.querySelector("[role='dialog'], [role='alertdialog']")) return;

  const mod = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
  const arrows: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };

  if (e.key === "Escape" && plain && selectionStore.hasSelection) {
    selectionStore.clear();
  } else if (mod && e.code === "KeyA") {
    e.preventDefault();
    selectionStore.selectAll();
  } else if (mod && e.code === "KeyC" && selectionStore.hasSelection) {
    e.preventDefault();
    selectionStore.copy();
  } else if (mod && e.code === "KeyX" && selectionStore.hasSelection) {
    e.preventDefault();
    void selectionStore.cut();
  } else if (mod && e.code === "KeyV" && selectionStore.hasClipboard) {
    e.preventDefault();
    void selectionStore.paste();
  } else if (plain && e.key in arrows && selectionStore.hasSelection) {
    // Menus, toolbars, lists, sliders and buttons use arrows for their own navigation.
    const navigation =
      "button, [role='menu'], [role='menubar'], [role='toolbar'], [role='listbox'], [role='tablist'], [role='slider'], [role='radiogroup'], [role='tree'], [role='grid']";
    if (target?.closest(navigation)) return;
    e.preventDefault();
    const [dx, dy] = arrows[e.key]!;
    void selectionStore.move(dx, dy);
  }
}
useEventListener(document, "keydown", handleSelectionKeys);

useShortcuts({
  // `Control+Shift+Z` (the redo button's shortcut) is the main redo shortcut; `Control+Y` is kept as an alternative.
  "Control+Y": () => selectionStore.redo(),
  "Control+Home": () => {
    const first = patternFileStore.openedPatterns.at(0);
    if (first) patternFileStore.switchPattern(first.id);
  },
  "Control+End": () => {
    const last = patternFileStore.openedPatterns.at(-1);
    if (last) patternFileStore.switchPattern(last.id);
  },
  ...Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [
      `Control+${n}`,
      () => {
        const pattern = patternFileStore.openedPatterns.at(n - 1);
        if (pattern) patternFileStore.switchPattern(pattern.id);
      },
    ]),
  ),
});
</script>

<template>
  <header tabindex="-1" :class="$style.header">
    <div data-tauri-drag-region="deep" :class="$style.bar">
      <div :class="$style.menu">
        <Menubar v-if="isLargeScreen" :menus="appMenu.desktopMenubarMenus" />
        <DropdownMenu v-else :items="appMenu.mobileDropdownMenuItems">
          <ButtonIcon icon="menu" variant="ghost" color="neutral" :tooltip="$t('app-menu-open')" />
        </DropdownMenu>
      </div>

      <ContextMenu :items="tabContextMenuOptions" :disabled="!isTauri">
        <Tabs
          :model-value="patternStore.pattern.id"
          :items="patternFileStore.openedPatterns.map(({ id, title, dirty }) => ({ label: title, value: id, dirty }))"
          :content="false"
          color="neutral"
          activation-mode="manual"
          :class="$style.tabs"
          @update:model-value="patternFileStore.switchPattern($event as string)"
          @contextmenu.capture="handleTabsContextMenu"
        >
          <template #leading="{ item }">
            <Icon name="dot" aria-hidden="true" :class="[$style.dirty, { [$style.invisible]: !item.dirty }]" />
          </template>

          <template #trailing="{ item }">
            <Button
              icon="close"
              size="sm"
              variant="ghost"
              :class="[$style.close, patternStore.pattern.id === item.value ? $style.active : $style.inactive]"
              @click.stop="patternFileStore.closePattern(item.value as string)"
            />
          </template>
        </Tabs>
      </ContextMenu>

      <div :class="$style.actions">
        <template v-if="!patternStore.pattern.isNil">
          <ButtonIcon
            data-testid="undo-button"
            icon="undo"
            color="neutral"
            variant="ghost"
            shortcut="Control+Z"
            :tooltip="$t('history-undo')"
            @click="() => selectionStore.undo()"
          />
          <ButtonIcon
            data-testid="redo-button"
            icon="redo"
            color="neutral"
            variant="ghost"
            shortcut="Control+Shift+Z"
            :tooltip="$t('history-redo')"
            @click="() => selectionStore.redo()"
          />
          <Separator orientation="vertical" />
        </template>

        <DropdownMenu :items="manageOptions" :modal="false">
          <ButtonIcon
            :loading="settingsStore.loadingUpdate"
            icon="settings"
            variant="ghost"
            color="neutral"
            :tooltip="$t('app-menu-manage')"
          />
        </DropdownMenu>

        <ButtonIcon
          v-if="!isTauri"
          variant="ghost"
          color="neutral"
          shortcut="F11"
          :icon="isFullscreen ? 'dullscreen-exit' : 'fullscreen'"
          :tooltip="isFullscreen ? $t('app-fullscreen-exit') : $t('app-fullscreen-enter')"
          @click="toggleFullscreen"
        />
      </div>
    </div>

    <WindowControls v-if="isTauri" />
  </header>
</template>

<style module>
.header {
  display: grid;
  grid-template-columns: 1fr auto;

  border-bottom: 1px solid var(--border-color-default);
}

.bar {
  display: grid;
  grid-template-columns: auto 1fr auto;

  height: 100%;
}

.menu {
  padding: calc(var(--spacing) * 1);
}

.tabs {
  overflow: hidden;

  padding-top: calc(var(--spacing) * 1);

  > [data-slot="wrapper"] {
    overflow: hidden;

    max-width: 100%;
    height: 100%;
    border-top-left-radius: var(--radius-lg);
    border-top-right-radius: var(--radius-lg);
  }

  /* The tab list is focusable, so the window drag script ignores it.
     Shrink it to the width of its tabs so the empty space after them stays a drag region. */

  /* Tabs shrink to fit the bar instead of scrolling, so the close button of every tab stays visible. */
  [data-slot="scroll"] {
    min-width: 0;
  }

  [data-slot="list"] {
    width: fit-content;
    min-width: 0;
    max-width: 100%;
    padding: 0;
    border-radius: 0;

    background-color: transparent;
  }

  [data-slot="list"] > [data-slot="indicator"] {
    inset: 0;

    height: 100%;
    border-bottom-right-radius: 0;
    border-bottom-left-radius: 0;

    box-shadow: none;
  }

  [data-slot="list"] > [data-slot="trigger"] {
    flex-shrink: 1;

    min-width: calc(var(--spacing) * 20);
    max-width: calc(var(--spacing) * 64);
    height: 100%;
    border-bottom-right-radius: 0;
    border-bottom-left-radius: 0;

    &:hover[data-state="inactive"] {
      background-color: var(--background-color-accented);
    }
  }
}

.dirty {
  flex-shrink: 0;

  width: calc(var(--spacing) * 3);
  height: calc(var(--spacing) * 3);

  &.invisible {
    visibility: hidden;
  }
}

.tabs [data-slot="trigger"] > [data-slot="label"] {
  /* Lets a long title shrink with an ellipsis. */
  min-width: 0;
}

.tabs button.close[data-slot="base"] {
  flex-shrink: 0;

  padding: 0;

  &.active {
    color: var(--text-color-inverted);
  }

  &.inactive {
    color: var(--text-color-default);
  }
}

.actions {
  display: flex;
  gap: calc(var(--spacing) * 2);
  align-items: center;

  height: 100%;
  padding: calc(var(--spacing) * 1);
}
</style>
