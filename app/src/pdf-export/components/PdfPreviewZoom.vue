<script lang="ts" setup>
import { ButtonIcon, InputNumber } from "@embroiderly/ui";

import type { PdfPreviewZoom } from "../lib/preview-zoom/";
import { PDF_PREVIEW_MAX_ZOOM, PDF_PREVIEW_MIN_ZOOM, nextPdfPreviewZoom } from "../lib/preview-zoom/";

/** Zoom controls of the PDF preview: fit modes, zoom out/in and an input with the zoom in percent. */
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
    <InputNumber
      :model-value="percent"
      :min="PDF_PREVIEW_MIN_ZOOM"
      :max="PDF_PREVIEW_MAX_ZOOM"
      :increment="false"
      :decrement="false"
      :format-options="{ style: 'unit', unit: 'percent', maximumFractionDigits: 0 }"
      :title="$t('pdf-export-zoom-hint')"
      :aria-label="$t('pdf-export-zoom')"
      :class="$style.percent"
      data-testid="pdf-preview-zoom-percent"
      @update:model-value="$event && emit('update:model-value', $event)"
    />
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

.percent[data-slot="base"] {
  width: calc(var(--spacing) * 16);
  padding-block: calc(var(--spacing) * 1);

  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  text-align: center;
}
</style>
