<script setup lang="ts">
import { InputNumber, Slider } from "@embroiderly/ui";

import { computed, useId } from "vue";

const modelValue = defineModel<number>({ required: true });
const {
  min = 0,
  max = 1,
  step = 0.01,
  percent = true,
} = defineProps<{
  label: string;
  min?: number;
  max?: number;
  step?: number;
  /** Whether to show the value as a percentage. */
  percent?: boolean;
  disabled?: boolean;
}>();

const id = useId();
/** A cleared input leaves the value as is. */
const value = computed({
  get: () => modelValue.value,
  set: (value: number | null | undefined) => {
    if (typeof value === "number") modelValue.value = value;
  },
});
</script>

<template>
  <div role="group" :aria-labelledby="id" :class="$style.root">
    <span :id="id" :class="$style.label">{{ label }}</span>
    <InputNumber
      v-model="value"
      :min="min"
      :max="max"
      :step="step"
      :format-options="percent ? { style: 'percent', maximumFractionDigits: 0 } : undefined"
      :increment="false"
      :decrement="false"
      :disabled="disabled"
      :aria-labelledby="id"
      :class="$style.input"
    />
    <Slider v-model="value" :min="min" :max="max" :step="step" :disabled="disabled" :class="$style.slider" />
  </div>
</template>

<style module>
.root {
  display: grid;
  grid-template-columns: minmax(0, 1fr) calc(var(--spacing) * 13);
  row-gap: calc(var(--spacing) * 1.5);
  align-items: center;
}

.label {
  overflow: hidden;

  font-size: var(--text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

input.input[data-slot="base"] {
  padding-block: calc(var(--spacing) * 0.5);
  padding-inline: calc(var(--spacing) * 1.5);

  text-align: end;
}

.slider {
  grid-column: 1 / -1;

  /* The thumb sticks out of the track on both sides. */
  box-sizing: border-box;
  padding-inline: calc(var(--spacing) * 0.5);
}
</style>
