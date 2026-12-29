<script lang="ts" setup>
import { Icon } from "@embroiderly/ui";

import { useElementSize, useEventListener, useWindowSize } from "@vueuse/core";
import { computed, onBeforeUnmount, reactive, ref, useTemplateRef } from "vue";

import { useToolbarItems } from "~/composables/useToolbarItems.ts";
import { useSettingsStore } from "~/settings/";
import { PaletteMode, useEditorStateStore } from "~/stores/";

export interface QuickAccessStripProps {
  /** The element over which the strip is shown (the canvas). */
  area: HTMLElement | null;
  disabled?: boolean;
}

const props = defineProps<QuickAccessStripProps>();

/** `Shift` is also pressed for shortcuts and to pick a color, so the strip waits a bit, unless the wheel is turned. */
const SHOW_DELAY = 250;
/** The distance from the cursor, so the strip doesn't cover the cells next to it. */
const CURSOR_OFFSET = 20;
const WINDOW_PADDING = 8;

const settingsStore = useSettingsStore();
const editorStateStore = useEditorStateStore();
const { quickTools } = useToolbarItems();

const enabled = computed(
  () =>
    settingsStore.toolbar.quickAccessAtCursor &&
    !props.disabled &&
    editorStateStore.paletteMode !== PaletteMode.Editing &&
    quickTools.value.length > 0,
);

const pointer = reactive({ x: 0, y: 0, inside: false });
const held = ref(false);
const visible = computed(() => held.value && pointer.inside && enabled.value);

let timeout: ReturnType<typeof setTimeout> | undefined;
function hide() {
  clearTimeout(timeout);
  held.value = false;
}
onBeforeUnmount(hide);

useEventListener(window, "keydown", (e: KeyboardEvent) => {
  if (e.key !== "Shift") return hide();
  if (e.repeat || e.ctrlKey || e.altKey) return;
  clearTimeout(timeout);
  timeout = setTimeout(() => (held.value = true), SHOW_DELAY);
});
useEventListener(window, "keyup", (e: KeyboardEvent) => {
  if (e.key === "Shift") hide();
});
useEventListener(window, "blur", hide);

const area = computed(() => props.area);
useEventListener(
  area,
  "pointermove",
  (e: PointerEvent) => Object.assign(pointer, { x: e.clientX, y: e.clientY, inside: true }),
  { capture: true },
);
useEventListener(area, "pointerleave", () => (pointer.inside = false));
// A press with `Shift` uses the tool, so the strip would only be in the way.
useEventListener(area, "pointerdown", hide, { capture: true });
useEventListener(
  area,
  "wheel",
  (e: WheelEvent) => {
    if (!e.shiftKey || e.ctrlKey || e.altKey || e.buttons) return;
    clearTimeout(timeout);
    Object.assign(pointer, { x: e.clientX, y: e.clientY, inside: true });
    held.value = true;
  },
  { capture: true, passive: true },
);

const strip = useTemplateRef("strip");
const { width, height } = useElementSize(strip, undefined, { box: "border-box" });
const { width: windowWidth, height: windowHeight } = useWindowSize();
const position = computed(() => {
  // On the other side of the cursor if there is no room.
  const place = (cursor: number, size: number, limit: number) => {
    const after = cursor + CURSOR_OFFSET;
    return after + size + WINDOW_PADDING <= limit ? after : Math.max(cursor - CURSOR_OFFSET - size, WINDOW_PADDING);
  };
  return {
    left: `${place(pointer.x, width.value, windowWidth.value)}px`,
    top: `${place(pointer.y, height.value, windowHeight.value)}px`,
  };
});
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" ref="strip" data-testid="quick-access-strip" :class="$style.strip" :style="position">
      <span
        v-for="item in quickTools"
        :key="item.id"
        :data-selected="item.selected || undefined"
        :class="[$style.tool, item.selected && $style.selected]"
      >
        <Icon :name="item.icon" :class="$style.icon" />
      </span>
    </div>
  </Teleport>
</template>

<style module>
.strip {
  pointer-events: none;

  position: fixed;
  z-index: 50;

  display: flex;
  gap: calc(var(--spacing) * 1);

  padding: calc(var(--spacing) * 1);
  border: 1px solid var(--border-color-default);
  border-radius: var(--radius-md);

  background-color: var(--background-color-default);
  box-shadow: var(--shadow-lg);
}

.tool {
  display: inline-flex;

  padding: calc(var(--spacing) * 1.5);
  border-radius: var(--radius-md);

  color: var(--text-color-dimmed);
}

.selected {
  color: var(--text-color-default);

  background-color: light-dark(var(--color-primary-200), var(--color-primary-950));
  box-shadow: inset 0 0 0 2px light-dark(var(--color-primary-800), var(--color-primary-500));
}

.icon {
  width: calc(var(--spacing) * 4);
  height: calc(var(--spacing) * 4);
}
</style>
