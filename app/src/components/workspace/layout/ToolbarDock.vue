<script lang="ts" setup>
import { computed } from "vue";

import { isToolbarGroupVisible, useToolbarDrag } from "~/composables/useToolbarDrag.ts";
import { useToolbarItems } from "~/composables/useToolbarItems.ts";
import type { ToolbarGroup as Group } from "~/composables/useToolbarItems.ts";
import { MIN_GROUP_GAP, QUICK_ACCESS_GROUP } from "~/lib/toolbar-layout.ts";
import type { ToolbarDock } from "~/lib/toolbar-layout.ts";
import { useSettingsStore } from "~/settings/";

import ToolbarGroup from "./ToolbarGroup.vue";

export interface ToolbarDockProps {
  dock: ToolbarDock;
  /** Whether the drawing tools are disabled. */
  disabled?: boolean;
  /** The element over which the drop zone for a new lane is shown. */
  dropZoneTarget: HTMLElement | null;
}

const { dock } = defineProps<ToolbarDockProps>();

const settingsStore = useSettingsStore();
const { docks } = useToolbarItems();
const { dragged, target } = useToolbarDrag();

const horizontal = computed(() => dock === "top" || dock === "bottom");

const lanes = computed(() =>
  docks.value[dock].map((groups) => {
    const firstVisible = groups.find((group) => isToolbarGroupVisible(group));
    return {
      visible: !!firstVisible,
      groups: groups.map((group) => {
        const min = group === firstVisible ? 0 : MIN_GROUP_GAP;
        const gap = settingsStore.toolbar.gaps[group.id] ?? 0;
        const [size, minSize] = horizontal.value ? ["width", "min-width"] : ["height", "min-height"];
        return {
          group,
          visible: isToolbarGroupVisible(group),
          gapStyle: { [size!]: `${min + gap}rem`, [minSize!]: `${min}rem` },
        };
      }),
    };
  }),
);
const visible = computed(() => lanes.value.some((lane) => lane.visible));

/** The tour shows stitch tools, wherever they are placed. */
const isTourTarget = ({ id, items }: Group) =>
  id !== QUICK_ACCESS_GROUP && items.some((item) => item.id === "tool-full");

const isDropZoneActive = computed(
  () => target.value?.position.dock === dock && target.value.position.lane === lanes.value.length,
);
</script>

<template>
  <div
    :class="[$style.root, $style[dock], horizontal ? $style.horizontal : $style.vertical, visible && $style.visible]"
    :data-toolbar-dock="dock"
  >
    <div v-show="visible" :class="$style.lanes">
      <div
        v-for="(lane, index) in lanes"
        v-show="lane.visible"
        :key="index"
        :data-dock="dock"
        :data-lane="index"
        :class="$style.lane"
      >
        <template v-for="{ group, visible: groupVisible, gapStyle } in lane.groups" :key="group.id">
          <div v-show="groupVisible" :class="$style.gap" :style="gapStyle"></div>
          <ToolbarGroup
            :group="group"
            :dock="dock"
            :disabled="disabled"
            :data-tour="isTourTarget(group) ? 'toolbar' : undefined"
          />
        </template>
      </div>
    </div>

    <!-- It's placed over the canvas, so the canvas isn't resized when dragging starts. -->
    <Teleport v-if="dropZoneTarget" :to="dropZoneTarget">
      <div
        v-show="dragged === 'group' || dragged === 'item'"
        :data-dock="dock"
        :data-lane="lanes.length"
        data-drop-zone
        :class="[
          $style.dropZone,
          $style[dock],
          horizontal ? $style.horizontal : $style.vertical,
          isDropZoneActive && $style.active,
        ]"
      ></div>
    </Teleport>
  </div>
</template>

<style module>
.root {
  --toolbar-border: 1px solid var(--border-color-default);

  position: relative;

  min-width: 0;
  min-height: 0;
}

.lanes {
  scrollbar-width: thin;

  overflow: auto;
  display: flex;
  gap: calc(var(--spacing) * 1);

  width: 100%;
  height: 100%;
  padding: calc(var(--spacing) * 1);
}

/* New lanes are added on the canvas side. */
.right > .lanes {
  flex-direction: row-reverse;
}

.top > .lanes {
  flex-direction: column;
}

.bottom > .lanes {
  flex-direction: column-reverse;
}

.left.visible {
  border-right: var(--toolbar-border);
}

.right.visible {
  border-left: var(--toolbar-border);
}

.top.visible {
  border-bottom: var(--toolbar-border);
}

.bottom.visible {
  border-top: var(--toolbar-border);
}

.lane {
  display: flex;

  /* Groups which don't fit the lane overflow it and are scrolled. */
  .vertical & {
    flex-direction: column;

    min-width: calc(var(--spacing) * 7);
    height: 100%;
  }

  .horizontal & {
    width: 100%;
    min-height: calc(var(--spacing) * 7);
  }
}

/* The empty space before a group. It shrinks if the window becomes smaller. */
.gap {
  flex: 0 1 auto;
}

.drop-zone {
  --zone-size: calc(var(--spacing) * 10);
  --zone-inset: calc(var(--spacing) * 12);

  position: absolute;
  z-index: 10;

  overflow: hidden;
  display: flex;

  padding: calc(var(--spacing) * 1);
  border: 2px dashed var(--color-primary);
  border-radius: var(--radius-md);

  background-color: color-mix(in oklab, var(--color-primary) 15%, var(--background-color-default));

  &.active {
    background-color: color-mix(in oklab, var(--color-primary) 35%, var(--background-color-default));
  }

  &.vertical {
    inset-block: var(--zone-inset);

    flex-direction: column;

    width: var(--zone-size);
  }

  &.horizontal {
    inset-inline: var(--zone-inset);

    height: var(--zone-size);
  }

  &.top {
    top: 0;
  }

  &.left {
    left: 0;
  }

  &.right {
    right: 0;
  }

  &.bottom {
    bottom: 0;
  }
}
</style>
