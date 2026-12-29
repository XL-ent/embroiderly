<script lang="ts" setup>
import { Button, Checkbox, ContextMenu, ToolSelect, Tooltip, useRemToPx } from "@embroiderly/ui";
import type { ContextMenuItem, ToolSelectProps } from "@embroiderly/ui";

import { useSortable } from "@vueuse/integrations/useSortable";
import { computed, nextTick, shallowRef, useTemplateRef } from "vue";

import { useI18n } from "~/composables/";
import { isToolbarGroupVisible, useToolbarDrag } from "~/composables/useToolbarDrag.ts";
import { useToolbarItems } from "~/composables/useToolbarItems.ts";
import type { ToolbarGroup } from "~/composables/useToolbarItems.ts";
import { QUICK_ACCESS_GROUP } from "~/lib/toolbar-layout.ts";
import type { ToolbarDock } from "~/lib/toolbar-layout.ts";
import type { PatternEditorTool } from "~/lib/tools/";
import { useSettingsStore } from "~/settings/";
import { useEditorStateStore, usePatternStore } from "~/stores/";

export interface ToolbarGroupProps {
  group: ToolbarGroup;
  /** The dock where the group is placed. */
  dock: ToolbarDock;
  /** Whether the drawing tools are disabled. */
  disabled?: boolean;
}

defineOptions({ inheritAttrs: false });

const { group, dock, disabled } = defineProps<ToolbarGroupProps>();

const editorStateStore = useEditorStateStore();
const patternStore = usePatternStore();
const settingsStore = useSettingsStore();

const { fluent } = useI18n();
const { isQuickItem, toggleQuickItem, placeQuickItem, removeQuickItem, moveItem, moveItemToNewGroup } =
  useToolbarItems();
const { startGroupDrag, startItemDrag, endItemDrag } = useToolbarDrag();

const { remToPx } = useRemToPx();

const visible = computed(() => isToolbarGroupVisible(group));
const isQuickAccess = computed(() => group.id === QUICK_ACCESS_GROUP);

/** The side of tooltips and dropdowns: towards the canvas. */
const side = computed(() => ({ top: "bottom", left: "right", right: "left", bottom: "top" } as const)[dock]);

const selectionColor = computed(() => {
  if (!settingsStore.other.usePaletteItemColorForStitchTools) return undefined;

  const palindex = editorStateStore.selectedPaletteItemIndex;
  if (patternStore.pattern.isNil || palindex === undefined) return undefined;

  return patternStore.pattern.palette.items[palindex]?.hex;
});

const toolSelectProps = computed<Partial<ToolSelectProps>>(() => ({
  disabled,
  ignoreRightClick: true,
  // The tools of the quick access group are the copies of the ones in other groups.
  passiveShortcuts: isQuickAccess.value,
  delayDuration: 200,
  tooltipOptions: { side: side.value },
  dropdownOptions: { side: side.value, align: "start", alignOffset: remToPx(-0.25) },
}));

/** The button on which the context menu was opened. */
const menuItemId = shallowRef<string>();
function handleContextMenu(event: MouseEvent) {
  const target = (event.target as Element).closest<HTMLElement>("[data-toolbar-slot]");
  menuItemId.value = target?.dataset["toolbarSlot"];
  if (menuItemId.value) return;
  event.preventDefault();
  event.stopPropagation();
}

const contextMenuItems = computed<ContextMenuItem[][]>(() => {
  const item = group.items.find(({ id }) => id === menuItemId.value);
  if (!item) return [];

  const quick = isQuickItem(item.id);
  const items: ContextMenuItem[][] = [
    [
      {
        icon: quick ? "minus" : "plus",
        label: fluent.$t(quick ? "toolbar-quick-access-remove" : "toolbar-quick-access-add"),
        onSelect: () => toggleQuickItem(item.id),
      },
    ],
  ];
  if ("tools" in item && item.tools.length > 1) {
    items.unshift(
      item.tools.map(({ icon, label, value }) => ({
        icon,
        label,
        disabled,
        onSelect: () => (editorStateStore.selectedTool = value as PatternEditorTool),
      })),
    );
  }
  return items;
});

// Buttons are dragged within the group, to other groups and outside of them, which makes a new group.
const root = useTemplateRef<HTMLElement>("root");
/** The node (maybe an empty one made by Vue) before which the dragged button was. */
let nextNode: Node | null = null;
useSortable(root, [], {
  group: "toolbar-items",
  draggable: "[data-toolbar-slot]",
  animation: 100,
  forceFallback: true, // Use custom implementation instead of built-in HTML5 features.
  fallbackOnBody: true, // Docks clip their content.
  fallbackTolerance: 5,
  onStart({ item }) {
    nextNode = item.nextSibling;
    startItemDrag(item, isQuickAccess.value);
  },
  onUpdate: () => {}, // The default handler changes the passed list, but there is none.
  onEnd({ from, to, item }) {
    const newGroup = endItemDrag();

    const id = item.dataset["toolbarSlot"]!;
    const target = to.dataset["toolbarGroup"]!;
    let next = item.nextElementSibling;
    while (next && !next.matches("[data-toolbar-slot]")) next = next.nextElementSibling;
    const before = (next as HTMLElement | null)?.dataset["toolbarSlot"];

    // Restore the original DOM position, so Vue can properly re-render the buttons.
    from.insertBefore(item, nextNode);

    void nextTick(() => {
      if (isQuickAccess.value) {
        // The button stays in its own group, so its copy is only removed.
        if (newGroup || target !== QUICK_ACCESS_GROUP) removeQuickItem(id);
        else placeQuickItem(id, before);
      } else if (newGroup) moveItemToNewGroup(id, newGroup.position, newGroup.gaps);
      else if (target === QUICK_ACCESS_GROUP) placeQuickItem(id, before);
      else moveItem(id, target, before);
    });
  },
});
</script>

<template>
  <ContextMenu :items="contextMenuItems">
    <div
      v-show="visible"
      ref="root"
      v-bind="$attrs"
      role="group"
      :data-toolbar-group="group.id"
      :aria-label="group.label"
      :class="[$style.root, dock === 'top' || dock === 'bottom' ? $style.horizontal : $style.vertical]"
      @contextmenu.capture="handleContextMenu"
    >
      <div
        data-toolbar-handle
        :title="$t('toolbar-move-group', { group: group.label })"
        :class="$style.handle"
        @pointerdown="(event) => startGroupDrag(event, group.id)"
      ></div>

      <template v-for="item in group.items" :key="item.id">
        <!-- Tool selects register shortcuts of their tools, so the hidden ones must stay mounted. -->
        <ToolSelect
          v-if="'tools' in item"
          v-show="!item.hidden"
          v-model="editorStateStore.selectedTool"
          v-bind="toolSelectProps"
          :items="item.tools"
          :selection-color="item.colored ? selectionColor : undefined"
          :data-toolbar-item="item.id"
          :data-toolbar-slot="item.id"
        />

        <Tooltip
          v-else-if="!item.hidden"
          :text="item.label"
          :shortcut="item.action.shortcut ?? item.action.toolbarShortcut"
          :delay-duration="200"
          :side="side"
        >
          <!-- Disabled buttons don't receive pointer events, so the tooltip is attached to the wrapper. -->
          <span :class="$style.action" :data-toolbar-slot="item.id">
            <!-- A click doesn't move the focus, so the keyboard (arrows, `Space`) keeps controlling the canvas. -->
            <Button
              square
              color="neutral"
              variant="ghost"
              :icon="item.icon"
              :disabled="item.action.disabled"
              :aria-label="item.label"
              :aria-pressed="item.action.checked"
              :data-toolbar-item="item.id"
              @mousedown.prevent
              @click="() => void item.action.onSelect()"
            />
          </span>
        </Tooltip>
      </template>

      <Checkbox
        v-if="isQuickAccess"
        v-model="settingsStore.toolbar.quickAccessAtCursor"
        :title="$t('toolbar-quick-access-at-cursor')"
        :aria-label="$t('toolbar-quick-access-at-cursor')"
        :class="$style['at-cursor']"
        @mousedown.prevent
      />
    </div>
  </ContextMenu>
</template>

<style module>
.root {
  display: flex;
  flex-shrink: 0;
  gap: calc(var(--spacing) * 1);

  background-color: var(--background-color-default);

  /* An empty group is shown while a button is dragged. */
  &.vertical {
    flex-direction: column;

    min-height: calc(var(--spacing) * 10);
  }

  &.horizontal {
    align-items: center;

    min-width: calc(var(--spacing) * 10);
  }
}

/* It also separates the group from the previous one. */
.handle {
  touch-action: none;
  cursor: grab;

  position: relative;

  flex-shrink: 0;

  border-radius: var(--radius-sm);

  &::before {
    content: "";

    position: absolute;
    inset: 0;

    margin: auto;
    border-radius: var(--radius-sm);

    background-color: var(--border-color-default);
  }

  &:hover::before {
    background-color: var(--color-primary);
  }

  .vertical > & {
    height: calc(var(--spacing) * 2);

    &::before {
      width: 60%;
      height: 3px;
    }
  }

  .horizontal > & {
    align-self: stretch;

    width: calc(var(--spacing) * 2);

    &::before {
      width: 3px;
      height: 60%;
    }
  }
}

.at-cursor {
  align-self: center;

  margin: calc(var(--spacing) * 1);
}

.action {
  display: inline-flex;

  button {
    color: var(--text-color-dimmed);

    &:disabled {
      pointer-events: none;

      opacity: 40%;
    }

    &[aria-pressed="true"] {
      background-color: var(--background-color-elevated);
    }
  }
}
</style>
