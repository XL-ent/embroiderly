<script lang="ts" setup>
import { ButtonIcon } from "@embroiderly/ui";

import type { PdfPreviewZoom } from "../lib/preview-zoom/";
import { nextPdfPreviewZoom } from "../lib/preview-zoom/";

/** Zoom controls of the PDF preview: fit modes, zoom out/in and the current zoom in percent. */
const { modelValue, percent } = defineProps<{
  modelValue: PdfPreviewZoom;
  /** The zoom in effect, in percent of the real size: for the fit modes, it depends on the panel size. */
  percent: number;
}>();
const emit = defineEmits<{ "update:model-value": [PdfPreviewZoom] }>();
</script>

<template>
  <div :class="$style.root" data-testid="pdf-preview-zoom">
    <ButtonIcon
      color="neutral"
      :variant="modelValue === 'fit' ? 'soft' : 'ghost'"
      icon="zoom-fit"
      size="sm"
      :tooltip="$t('canvas-zoom-fit')"
      :delay-duration="200"
      data-testid="pdf-preview-zoom-fit"
      @click="emit('update:model-value', 'fit')"
    />
    <ButtonIcon
      color="neutral"
      :variant="modelValue === 'fit-width' ? 'soft' : 'ghost'"
      icon="zoom-fit-width"
      size="sm"
      :tooltip="$t('canvas-zoom-fit-width')"
      :delay-duration="200"
      data-testid="pdf-preview-zoom-fit-width"
      @click="emit('update:model-value', 'fit-width')"
    />
    <ButtonIcon
      color="neutral"
      variant="ghost"
      icon="zoom-out"
      size="sm"
      :tooltip="$t('canvas-zoom-out')"
      :delay-duration="200"
      data-testid="pdf-preview-zoom-out"
      @click="emit('update:model-value', nextPdfPreviewZoom(percent, -1))"
    />
    <span :class="$style.percent" data-testid="pdf-preview-zoom-percent">{{ percent }}%</span>
    <ButtonIcon
      color="neutral"
      variant="ghost"
      icon="zoom-in"
      size="sm"
      :tooltip="$t('canvas-zoom-in')"
      :delay-duration="200"
      data-testid="pdf-preview-zoom-in"
      @click="emit('update:model-value', nextPdfPreviewZoom(percent, 1))"
    />
  </div>
</template>

<style module>
.root {
  display: flex;
  column-gap: calc(var(--spacing) * 0.5);
  align-items: center;
}

.percent {
  min-width: calc(var(--spacing) * 11);

  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  text-align: center;
}
</style>
