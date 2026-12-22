<script lang="ts" setup>
import { Button, Separator, ToolSelect, Tooltip, useRemToPx, useShortcuts } from "@embroiderly/ui";
import type { ToolSelectProps } from "@embroiderly/ui";

import { computed } from "vue";

import { useToolbarItems } from "~/composables/useToolbarItems.ts";
import { tools } from "~/lib/tools/";
import { useSettingsStore } from "~/settings/";
import { useEditorStateStore, usePatternStore } from "~/stores/";

export interface EditorWorkspaceToolbarProps {
  /** Whether the drawing tools are disabled. */
  disabled?: boolean;
}

const { disabled } = defineProps<EditorWorkspaceToolbarProps>();

const editorStateStore = useEditorStateStore();
const patternStore = usePatternStore();
const settingsStore = useSettingsStore();

const { groups } = useToolbarItems();
const { remToPx } = useRemToPx();

const selectionColor = computed(() => {
  if (!settingsStore.other.usePaletteItemColorForStitchTools) return undefined;

  const palindex = editorStateStore.selectedPaletteItemIndex;
  if (patternStore.pattern.isNil || palindex === undefined) return undefined;

  return patternStore.pattern.palette.items[palindex]?.hex;
});

const toolSelectProps = computed<Partial<ToolSelectProps>>(() => ({
  disabled,
  delayDuration: 200,
  tooltipOptions: { side: "right" },
  dropdownOptions: { side: "right", align: "start", alignOffset: remToPx(-0.25) },
}));

/** Toolbar columns. A group has a separator if there is a visible group above it. */
const columns = computed(() =>
  [0, 1].map((column) => {
    let hasVisibleAbove = false;
    return groups.value
      .filter((group) => group.column === column)
      .map((group) => {
        const visible = group.items.some((item) => !item.hidden);
        const separated = visible && hasVisibleAbove;
        hasVisibleAbove ||= visible;
        return { id: group.id, items: group.items, visible, separated };
      });
  }),
);

// Define shorter key sequences for enabling top-left and bottom-left positional stitch tools if the user hasn't typed the full shortcut.
useShortcuts({
  "P-T": () => (editorStateStore.selectedTool = tools.PetiteStitchTL),
  "P-B": () => (editorStateStore.selectedTool = tools.PetiteStitchBL),

  "Q-T": () => (editorStateStore.selectedTool = tools.QuarterStitchTL),
  "Q-B": () => (editorStateStore.selectedTool = tools.QuarterStitchBL),
});
</script>

<template>
  <div v-show="columns.flat().some((group) => group.visible)" :class="$style.root">
    <div
      v-for="(column, index) in columns"
      v-show="column.some((group) => group.visible)"
      :key="index"
      :class="$style.column"
    >
      <template v-for="group in column" :key="group.id">
        <Separator v-if="group.separated" decorative />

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
          />

          <Tooltip
            v-else-if="!item.hidden"
            :text="item.label"
            :shortcut="item.action.shortcut ?? item.action.toolbarShortcut"
            :delay-duration="200"
            side="right"
          >
            <!-- Disabled buttons don't receive pointer events, so the tooltip is attached to the wrapper. -->
            <span :class="$style.action">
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
      </template>
    </div>
  </div>
</template>

<style module>
.root {
  overflow-y: auto;
  display: flex;
  gap: calc(var(--spacing) * 1);

  height: 100%;
}

.column {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 1);

  height: fit-content;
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
