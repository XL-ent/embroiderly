<script setup lang="ts">
import { Button, ButtonIcon, InputNumberSlider, Popover } from "@embroiderly/ui";

/** Adjusts the real size of the preview: the user makes the outline as large as a real bank card. */
const pxPerInch = defineModel<number>({ required: true });
defineProps<{ calibrated: boolean }>();
const emit = defineEmits<{ reset: [] }>();

/** The size of bank cards (ISO/IEC 7810 ID-1), in inches. */
const CARD_WIDTH = 85.6 / 25.4;
const CARD_HEIGHT = 53.98 / 25.4;
</script>

<template>
  <Popover side="top" align="start">
    <ButtonIcon
      color="neutral"
      variant="ghost"
      icon="rulers"
      size="sm"
      :tooltip="$t('pdf-export-calibration')"
      :delay-duration="200"
      data-testid="pdf-calibration"
    />

    <template #content>
      <div :class="$style.root">
        <p :class="$style.hint">{{ $t("pdf-export-calibration-hint") }}</p>
        <InputNumberSlider
          v-model="pxPerInch"
          :min="50"
          :max="300"
          :step="0.5"
          :format-options="{ maximumFractionDigits: 1, minimumFractionDigits: 1 }"
        />
        <div
          :class="$style.card"
          :style="{ width: `${CARD_WIDTH * pxPerInch}px`, height: `${CARD_HEIGHT * pxPerInch}px` }"
          data-testid="pdf-calibration-card"
        >
          {{ $t("pdf-export-calibration-card") }}
        </div>
        <Button
          size="sm"
          variant="outline"
          color="neutral"
          :disabled="!calibrated"
          :label="$t('pdf-export-calibration-reset')"
          @click="emit('reset')"
        />
      </div>
    </template>
  </Popover>
</template>

<style module>
.root {
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  align-items: flex-start;

  max-width: 90vw;
  max-height: 80vh;
  padding: calc(var(--spacing) * 4);
}

.hint {
  max-width: var(--container-sm);
  margin: 0;

  font-size: var(--text-sm);
}

.card {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;

  box-sizing: border-box;
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-lg);

  font-size: var(--text-sm);
  color: var(--text-color-muted);
}
</style>
