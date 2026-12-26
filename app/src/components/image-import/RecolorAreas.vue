<script setup lang="ts">
import { Button, Checkbox, FormField, Icon, InputNumberSlider } from "@embroiderly/ui";

import { computed } from "vue";

import { MAX_RECOLOR_SHADES, changeRecolorArea } from "./recolor-areas.ts";
import type { RecolorArea, RecolorTool } from "./recolor-areas.ts";

const areas = defineModel<RecolorArea[]>("areas", { required: true });

/** The index of the area being changed. */
const activeIndex = defineModel<number | undefined>("activeIndex", { required: true });

const tool = defineModel<RecolorTool | undefined>("tool", { required: true });
const wandTolerance = defineModel<number>("wandTolerance", { required: true });

defineProps<{
  disabled?: boolean;
  /** Whether the active area still follows the tolerance of the magic wand. */
  wandArea?: boolean;
}>();
const emit = defineEmits<{
  /** The border of the active area is to be moved by one cell. */
  resize: [direction: "grow" | "shrink"];
  selectAll: [];
  invert: [];
  deselect: [];
  /** The active area is to be removed. */
  remove: [];
}>();

const activeArea = computed(() => (activeIndex.value === undefined ? undefined : areas.value[activeIndex.value]));

/** Returns a model of the active area's property. */
function property<K extends "strength" | "shading" | "shades" | "paletteOnly">(key: K) {
  return computed({
    get: () => activeArea.value?.[key],
    set: (value) => {
      if (value === undefined || !activeArea.value) return;
      areas.value = changeRecolorArea(areas.value, activeIndex.value!, { [key]: value });
    },
  });
}
const strength = property("strength");
const shading = property("shading");
const shades = property("shades");
const paletteOnly = property("paletteOnly");

function toggleTool(value: RecolorTool) {
  tool.value = tool.value === value ? undefined : value;
}

function select(index: number) {
  if (index === activeIndex.value) return emit("deselect");
  activeIndex.value = index;
  tool.value = undefined;
}

const selectionActions = computed(() => [
  {
    icon: "select-all",
    label: "selection-select-all",
    shortcut: "Ctrl+A",
    disabled: false,
    run: () => emit("selectAll"),
  },
  { icon: "select-inverse", label: "selection-invert", shortcut: "Alt+I", disabled: false, run: () => emit("invert") },
  {
    icon: "select-off",
    label: "selection-deselect",
    shortcut: "Esc",
    disabled: !activeArea.value,
    run: () => emit("deselect"),
  },
]);
</script>

<template>
  <div :class="$style.hint">
    {{
      !activeArea
        ? $t("image-import-recolor-hint")
        : activeArea.color
          ? $t("image-import-recolor-adjust-hint")
          : $t("image-import-recolor-color-hint")
    }}
  </div>

  <div :class="$style.row">
    <Button
      size="sm"
      color="neutral"
      :variant="tool === 'lasso' ? 'solid' : 'outline'"
      :label="$t('image-import-recolor-lasso')"
      :disabled="disabled"
      @click="toggleTool('lasso')"
    >
      <template #leading><Icon name="select-lasso" /></template>
    </Button>
    <Button
      size="sm"
      color="neutral"
      :variant="tool === 'wand' ? 'solid' : 'outline'"
      :label="$t('image-import-recolor-wand')"
      :disabled="disabled"
      @click="toggleTool('wand')"
    >
      <template #leading><Icon name="select-magic-wand" /></template>
    </Button>
    <Button
      size="sm"
      color="neutral"
      :variant="tool === 'eyedropper' ? 'solid' : 'outline'"
      :label="$t('image-import-recolor-eyedropper')"
      :disabled="disabled || !activeArea"
      @click="toggleTool('eyedropper')"
    >
      <template #leading><Icon name="eyedropper" /></template>
    </Button>
  </div>

  <div :class="$style.row">
    <Button
      v-for="{ icon, label, shortcut, disabled: off, run } in selectionActions"
      :key="icon"
      square
      size="sm"
      color="neutral"
      variant="outline"
      :title="`${$t(label)} (${shortcut})`"
      :aria-label="$t(label)"
      :disabled="disabled || off"
      @click="run"
    >
      <template #leading><Icon :name="icon" /></template>
    </Button>
  </div>
  <div v-if="activeArea" :class="$style.hint">{{ $t("image-import-recolor-modifiers-hint") }}</div>

  <FormField v-if="tool === 'wand' || wandArea" :label="$t('image-import-recolor-tolerance')">
    <InputNumberSlider
      v-model="wandTolerance"
      :min="0"
      :max="1"
      :step="0.01"
      :format-options="{ style: 'percent', maximumFractionDigits: 0 }"
    />
  </FormField>

  <div v-if="areas.length" :class="$style.areas">
    <Button
      v-for="(area, i) in areas"
      :key="i"
      size="sm"
      color="neutral"
      :variant="i === activeIndex ? 'solid' : 'outline'"
      :label="area.color?.title || $t('image-import-recolor-no-color')"
      :aria-pressed="i === activeIndex"
      data-testid="recolor-area"
      @click="select(i)"
    >
      <template #leading>
        <span :class="$style.swatch" :style="{ backgroundColor: area.color?.hex }"></span>
      </template>
    </Button>
  </div>

  <template v-if="activeArea">
    <div :class="$style.row">
      <span :class="$style.hint">{{ $t("image-import-recolor-border") }}</span>
      <Button
        size="sm"
        color="neutral"
        variant="outline"
        label="−1"
        :title="$t('image-import-recolor-shrink')"
        :aria-label="$t('image-import-recolor-shrink')"
        @click="emit('resize', 'shrink')"
      />
      <Button
        size="sm"
        color="neutral"
        variant="outline"
        label="+1"
        :title="$t('image-import-recolor-grow')"
        :aria-label="$t('image-import-recolor-grow')"
        @click="emit('resize', 'grow')"
      />
    </div>

    <FormField :label="$t('image-import-recolor-strength')">
      <InputNumberSlider
        v-model="strength"
        :min="0"
        :max="1"
        :step="0.01"
        :disabled="!activeArea.color"
        :format-options="{ style: 'percent', maximumFractionDigits: 0 }"
      />
    </FormField>
    <FormField :label="$t('image-import-recolor-shading')">
      <InputNumberSlider
        v-model="shading"
        :min="0"
        :max="1"
        :step="0.01"
        :disabled="!activeArea.color"
        :format-options="{ style: 'percent', maximumFractionDigits: 0 }"
      />
    </FormField>
    <FormField :label="$t('image-import-recolor-shades')">
      <InputNumberSlider v-model="shades" :min="1" :max="MAX_RECOLOR_SHADES" :disabled="!activeArea.color" />
    </FormField>
    <Checkbox v-model="paletteOnly" :disabled="!activeArea.color" :label="$t('image-import-recolor-palette-only')" />

    <div :class="$style.row">
      <Button
        size="sm"
        color="neutral"
        variant="outline"
        :label="$t('image-import-recolor-done')"
        @click="emit('deselect')"
      />
      <Button
        size="sm"
        color="neutral"
        variant="ghost"
        :label="$t('image-import-recolor-remove')"
        @click="emit('remove')"
      />
    </div>
  </template>
</template>

<style module>
.hint {
  font-size: var(--text-sm);
  color: var(--text-color-muted);
}

.row,
.areas {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--spacing) * 2);
  align-items: center;
}

.swatch {
  flex-shrink: 0;

  width: 1em;
  height: 1em;
  border: 1px solid var(--border-color-default);
  border-radius: 2px;
}
</style>
