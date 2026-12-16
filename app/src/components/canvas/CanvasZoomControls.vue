<script lang="ts" setup>
import { ButtonIcon, FormFieldGroup, InputNumber, Slider } from "@embroiderly/ui";

import { ref, watch } from "vue";

import type { ZoomState } from "~/lib/types/";

const {
  modelValue: zoom,
  min = 0,
  max = 100,
  disabled = false,
} = defineProps<{
  modelValue: ZoomState;
  min?: number;
  max?: number;
  disabled?: boolean;
}>();
const emit = defineEmits<{
  "update:model-value": [ZoomState];
}>();

const lastNumericZoom = ref(typeof zoom === "number" ? zoom : 100);
watch(
  () => zoom,
  (value) => {
    if (typeof value === "number") {
      lastNumericZoom.value = value;
    }
  },
  { immediate: true },
);

const fitOptions = [
  { value: "fit", icon: "zoom-fit", label: "canvas-zoom-fit", shortcut: "Control+0" },
  { value: "fit-width", icon: "zoom-fit-width", label: "canvas-zoom-fit-width" },
  { value: "fit-height", icon: "zoom-fit-height", label: "canvas-zoom-fit-height" },
] as const;

function zoomIn() {
  if (disabled) return;
  emit("update:model-value", Math.min(lastNumericZoom.value + 10, max));
}

function zoomOut() {
  if (disabled) return;
  emit("update:model-value", Math.max(lastNumericZoom.value - 10, min));
}
</script>

<template>
  <div :class="$style.root">
    <div :class="$style.fit">
      <ButtonIcon
        v-for="option in fitOptions"
        :key="option.value"
        color="neutral"
        variant="ghost"
        :icon="option.icon"
        size="sm"
        :tooltip="$t(option.label)"
        :shortcut="'shortcut' in option ? option.shortcut : undefined"
        :delay-duration="200"
        :disabled="disabled"
        @click="emit('update:model-value', option.value)"
      />
    </div>

    <FormFieldGroup :class="$style.zoom">
      <InputNumber
        :model-value="lastNumericZoom"
        variant="outline"
        :min="min"
        :max="max"
        :increment="false"
        :decrement="false"
        :disabled="disabled"
        :class="$style.input"
        @update:model-value="emit('update:model-value', $event!)"
      />
    </FormFieldGroup>

    <div :class="$style.controls">
      <ButtonIcon
        color="neutral"
        variant="ghost"
        icon="zoom-out"
        size="sm"
        :tooltip="$t('canvas-zoom-out')"
        shortcut="Control+-"
        :delay-duration="200"
        :disabled="disabled"
        @click="zoomOut"
      />

      <Slider
        :model-value="lastNumericZoom"
        tooltip
        :min="min"
        :max="max"
        :disabled="disabled"
        :class="$style.slider"
        @update:model-value="emit('update:model-value', $event as number)"
      />

      <ButtonIcon
        color="neutral"
        variant="ghost"
        icon="zoom-in"
        size="sm"
        :tooltip="$t('canvas-zoom-in')"
        shortcut="Control+="
        :delay-duration="200"
        :disabled="disabled"
        @click="zoomIn"
      />
    </div>
  </div>
</template>

<style module>
.root {
  display: flex;
  column-gap: calc(var(--spacing) * 2);
  align-items: center;
}

.fit {
  display: flex;
  flex-shrink: 0;
  column-gap: calc(var(--spacing) * 0.5);
  align-items: center;
}

.zoom {
  flex-shrink: 0;

  width: calc(var(--spacing) * 12);
}

.controls {
  display: flex;
  flex-grow: 1;
  column-gap: calc(var(--spacing) * 1);
  align-items: center;
}

/* Make the input and slider a bit smaller. */

.input[data-slot="base"] {
  padding-block: calc(var(--spacing) * 1);
  padding-inline: calc(var(--spacing) * 2);

  font-size: var(--text-xs);
}

.slider {
  flex-grow: 1;

  [data-slot="track"] {
    height: calc(var(--spacing) * 1.5);
  }

  [data-slot="thumb"] {
    width: calc(var(--spacing) * 3);
    height: calc(var(--spacing) * 3);
  }
}
</style>
