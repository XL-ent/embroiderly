<script lang="ts" setup>
import { insertNodeAt, removeNode } from "@vueuse/integrations/useSortable";
import Sortable from "sortablejs";
import { computed, nextTick, onBeforeUnmount } from "vue";
import type { ComponentPublicInstance } from "vue";

import { useToolbarItems } from "~/composables/useToolbarItems.ts";
import type { ToolbarDock } from "~/lib/toolbar-layout.ts";

import ToolbarGroup from "./ToolbarGroup.vue";

export interface ToolbarDockProps {
  dock: ToolbarDock;
  /** Whether the drawing tools are disabled. */
  disabled?: boolean;
  /** The element over which the drop zone for a new lane is shown. */
  dropZoneTarget: HTMLElement | null;
}

/** Whether a group of any dock is being dragged. */
const dragging = defineModel<boolean>("dragging", { required: true });
const { dock } = defineProps<ToolbarDockProps>();

const { docks, moveGroup } = useToolbarItems();

const horizontal = computed(() => dock === "top" || dock === "bottom");

const lanes = computed(() =>
  docks.value[dock].map((groups) => ({
    groups,
    visible: groups.some((group) => !group.hidden && group.items.some((item) => !item.hidden)),
  })),
);
const visible = computed(() => lanes.value.some((lane) => lane.visible));

const sortables = new Map<HTMLElement, Sortable>();
onBeforeUnmount(() => sortables.forEach((sortable) => sortable.destroy()));

/** Makes a lane (or the drop zone for a new lane) accept groups of all docks. */
function setupLane(ref: Element | ComponentPublicInstance | null) {
  // Drop instances of removed lanes.
  for (const [el, sortable] of sortables) {
    if (el.isConnected || el === ref) continue;
    sortable.destroy();
    sortables.delete(el);
  }

  if (!(ref instanceof HTMLElement) || sortables.has(ref)) return;
  const sortable = Sortable.create(ref, {
    group: "toolbar",
    draggable: "[data-toolbar-group]",
    handle: "[data-toolbar-handle]",
    animation: 100,
    forceFallback: true, // Use custom implementation instead of built-in HTML5 features.
    fallbackOnBody: true, // Docks clip their content.
    fallbackTolerance: 3,
    onStart: () => (dragging.value = true),
    onEnd({ from, to, item, oldIndex }) {
      dragging.value = false;

      const id = item.dataset["toolbarGroup"];
      const target = to.dataset as { dock?: ToolbarDock; lane?: string };
      const index = [...to.querySelectorAll(":scope > [data-toolbar-group]")].indexOf(item);

      // Restore the original DOM position, so Vue can properly re-render the docks.
      removeNode(item);
      insertNodeAt(from, item, oldIndex!);

      if (!id || !target.dock) return;
      const position = { dock: target.dock, lane: Number(target.lane), index };
      void nextTick(() => moveGroup(id, position));
    },
  });
  sortables.set(ref, sortable);
}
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
        :ref="setupLane"
        :data-dock="dock"
        :data-lane="index"
        :class="$style.lane"
      >
        <ToolbarGroup
          v-for="group in lane.groups"
          :key="group.id"
          :group="group"
          :dock="dock"
          :disabled="disabled"
          :data-toolbar-group="group.id"
          :data-tour="group.id === 'stitches' ? 'toolbar' : undefined"
        />
      </div>
    </div>

    <!-- It's placed over the canvas, so the canvas isn't resized when dragging starts. -->
    <Teleport v-if="dropZoneTarget" :to="dropZoneTarget">
      <div
        v-show="dragging"
        :ref="setupLane"
        :data-dock="dock"
        :data-lane="lanes.length"
        :class="[$style.dropZone, $style[dock], horizontal ? $style.horizontal : $style.vertical]"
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
  gap: calc(var(--spacing) * 1);

  .vertical & {
    flex-direction: column;

    min-width: calc(var(--spacing) * 7);
    height: fit-content;
    min-height: 100%;
  }

  .horizontal & {
    width: fit-content;
    min-width: 100%;
    min-height: calc(var(--spacing) * 7);
  }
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
