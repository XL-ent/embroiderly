<script setup lang="ts">
import {
  Button,
  ButtonIcon,
  Checkbox,
  FormField,
  FormFieldSet,
  InputColor,
  InputNumber,
  RadioGroup,
  Select,
} from "@embroiderly/ui";

import { computed, ref, watch } from "vue";

import { useI18n } from "~/composables/";

import { DEFAULT_PDF_OUTPUT_SETTINGS, PDF_MARGIN_KEYS, PDF_PLACEMENTS, switchPdfPaper } from "../lib/settings/";
import type { PdfOutputSettings, PdfPaper } from "../lib/settings/";

import AsideBlock from "./utils/AsideBlock.vue";

const settings = defineModel<PdfOutputSettings>({ required: true });
const { templateUsesSettings, showResetTemplate = true } = defineProps<{
  templateUsesSettings: boolean;
  /** Whether the pattern has a template of its own. */
  showResetTemplate?: boolean;
}>();
const emit = defineEmits<{ resetSettings: []; resetTemplate: [] }>();

const { fluent } = useI18n();

const paperOptions = computed(() => [
  { label: fluent.$t("pdf-export-output-paper-a4"), value: "a4" },
  { label: fluent.$t("pdf-export-output-paper-us-letter"), value: "us-letter" },
  { label: fluent.$t("pdf-export-output-paper-fit"), value: "fit" },
]);

const isFitPaper = computed(() => settings.value.paper === "fit");

const placementOptions = computed(() =>
  PDF_PLACEMENTS.map((value) => ({ label: fluent.$t("pdf-export-output-placement-option", { value }), value })),
);

const scaleModeOptions = computed(() => [
  { label: fluent.$t("pdf-export-output-scale-mode-percent"), value: "percent" },
  { label: fluent.$t("pdf-export-output-scale-mode-mm"), value: "mm" },
]);
const scaleMode = computed(() => settings.value.scaleMode);

const gridNumbersOptions = computed(() => [
  { label: fluent.$t("pdf-export-output-grid-numbers-contour"), value: "contour" },
  { label: fluent.$t("pdf-export-output-grid-numbers-frame"), value: "frame" },
]);

function update<K extends keyof PdfOutputSettings>(key: K, value: PdfOutputSettings[K]) {
  settings.value = { ...settings.value, [key]: value };
}

/** Whether changing one margin changes all of them. Locked at first when the margins of the paper are the same. */
const marginsLocked = ref(false);
const marginsEqual = computed(() => PDF_MARGIN_KEYS.every((key) => settings.value[key] === settings.value.marginTop));
watch(
  [() => settings.value.paper, marginsEqual],
  ([paper, equal], [previousPaper]) => {
    // Different margins may also be saved in the pattern: they must not be overwritten by a change of one of them.
    if (paper !== previousPaper || !equal) marginsLocked.value = equal;
  },
  { immediate: true },
);

function toggleMarginsLock() {
  marginsLocked.value = !marginsLocked.value;
}

function updateMargin(key: (typeof PDF_MARGIN_KEYS)[number], value: number) {
  const keys = marginsLocked.value ? PDF_MARGIN_KEYS : [key];
  settings.value = { ...settings.value, ...Object.fromEntries(keys.map((k) => [k, value])) };
}

/** Every paper keeps its own page and scale values: switching the paper brings them back. */
function updatePaper(paper: PdfPaper) {
  settings.value = switchPdfPaper(settings.value, paper);
}
</script>

<template>
  <AsideBlock :title="$t('pdf-export-output')">
    <p v-if="!templateUsesSettings" :class="$style.warning">{{ $t("pdf-export-output-template-outdated") }}</p>

    <FormFieldSet :legend="$t('pdf-export-output-page')">
      <FormField :label="$t('pdf-export-output-paper')" :description="$t('pdf-export-output-paper-description')">
        <RadioGroup
          :model-value="settings.paper"
          :items="paperOptions"
          @update:model-value="updatePaper($event as PdfPaper)"
        />
      </FormField>

      <FormField :label="$t('pdf-export-output-margin')">
        <div :class="$style.margins">
          <FormField v-for="key in PDF_MARGIN_KEYS" :key="key" :label="$t('pdf-export-output-margin-side', { key })">
            <InputNumber
              :model-value="settings[key]"
              :min="5"
              :max="50"
              @update:model-value="updateMargin(key, $event ?? DEFAULT_PDF_OUTPUT_SETTINGS[key])"
            />
          </FormField>
          <ButtonIcon
            :icon="marginsLocked ? 'lock' : 'lock-open'"
            :tooltip="$t(marginsLocked ? 'pdf-export-output-margins-unlock' : 'pdf-export-output-margins-lock')"
            :color="marginsLocked ? 'primary' : 'neutral'"
            variant="ghost"
            :aria-pressed="marginsLocked"
            :class="$style.marginsLock"
            data-testid="pdf-margins-lock"
            @click="toggleMarginsLock"
          />
        </div>
      </FormField>

      <FormField :label="$t('pdf-export-output-placement')">
        <Select
          :model-value="settings.placement"
          :items="placementOptions"
          :disabled="isFitPaper"
          @update:model-value="update('placement', ($event ?? 'top-left') as PdfOutputSettings['placement'])"
        />
      </FormField>

      <FormField :label="$t('pdf-export-output-overlap')">
        <InputNumber
          :model-value="settings.overlap"
          :disabled="isFitPaper"
          :min="0"
          :max="10"
          @update:model-value="update('overlap', $event ?? 0)"
        />
      </FormField>
    </FormFieldSet>

    <FormFieldSet :legend="$t('pdf-export-output-scaling')">
      <RadioGroup
        :model-value="scaleMode"
        :items="scaleModeOptions"
        @update:model-value="update('scaleMode', $event as PdfOutputSettings['scaleMode'])"
      />

      <FormField :label="$t('pdf-export-output-scale')" :description="$t('pdf-export-output-scale-description')">
        <InputNumber
          :model-value="settings.scale"
          :disabled="scaleMode !== 'percent'"
          :min="25"
          :max="400"
          :step="5"
          @update:model-value="update('scale', $event ?? DEFAULT_PDF_OUTPUT_SETTINGS.scale)"
        />
      </FormField>

      <FormField :label="$t('pdf-export-output-cell-size')">
        <InputNumber
          :model-value="settings.cellSize"
          :disabled="scaleMode !== 'mm'"
          :min="0.5"
          :max="20"
          :step="0.1"
          :format-options="{ maximumFractionDigits: 2 }"
          @update:model-value="update('cellSize', $event ?? DEFAULT_PDF_OUTPUT_SETTINGS.cellSize)"
        />
      </FormField>
    </FormFieldSet>

    <FormFieldSet :legend="$t('pdf-export-output-grid')">
      <FormField :label="$t('pdf-export-output-grid-numbers')">
        <RadioGroup
          :model-value="settings.gridNumbers"
          :items="gridNumbersOptions"
          @update:model-value="update('gridNumbers', $event as PdfOutputSettings['gridNumbers'])"
        />
      </FormField>

      <FormField :label="$t('pdf-export-output-label-size')">
        <InputNumber
          :model-value="settings.labelSize"
          :min="4"
          :max="16"
          @update:model-value="update('labelSize', $event ?? DEFAULT_PDF_OUTPUT_SETTINGS.labelSize)"
        />
      </FormField>

      <FormField :label="$t('pdf-export-output-minor-lines')">
        <InputColor :model-value="settings.minorLineColor" @update:model-value="update('minorLineColor', $event)" />
        <InputNumber
          :model-value="settings.minorLineWidth"
          :min="0.05"
          :max="2"
          :step="0.05"
          :format-options="{ maximumFractionDigits: 2 }"
          @update:model-value="update('minorLineWidth', $event ?? DEFAULT_PDF_OUTPUT_SETTINGS.minorLineWidth)"
        />
      </FormField>

      <FormField :label="$t('pdf-export-output-major-lines')">
        <InputColor :model-value="settings.majorLineColor" @update:model-value="update('majorLineColor', $event)" />
        <InputNumber
          :model-value="settings.majorLineWidth"
          :min="0.05"
          :max="2"
          :step="0.05"
          :format-options="{ maximumFractionDigits: 2 }"
          @update:model-value="update('majorLineWidth', $event ?? DEFAULT_PDF_OUTPUT_SETTINGS.majorLineWidth)"
        />
      </FormField>

      <Checkbox
        :model-value="settings.centerLines"
        :label="$t('pdf-export-output-center-lines')"
        @update:model-value="update('centerLines', $event as boolean)"
      />
      <FormField :label="$t('pdf-export-output-center-lines-style')">
        <InputColor :model-value="settings.centerLineColor" @update:model-value="update('centerLineColor', $event)" />
        <InputNumber
          :model-value="settings.centerLineWidth"
          :min="0.05"
          :max="3"
          :step="0.05"
          :format-options="{ maximumFractionDigits: 2 }"
          @update:model-value="update('centerLineWidth', $event ?? DEFAULT_PDF_OUTPUT_SETTINGS.centerLineWidth)"
        />
      </FormField>
    </FormFieldSet>

    <FormFieldSet :legend="$t('pdf-export-output-charts')">
      <Checkbox
        :model-value="settings.colorChart"
        :label="$t('pdf-export-output-color-chart')"
        @update:model-value="update('colorChart', $event as boolean)"
      />
      <Checkbox
        :model-value="settings.monoChart"
        :label="$t('pdf-export-output-mono-chart')"
        @update:model-value="update('monoChart', $event as boolean)"
      />
    </FormFieldSet>

    <Button
      variant="outline"
      size="sm"
      :label="$t('pdf-export-output-reset-settings')"
      data-testid="pdf-reset-settings"
      @click="emit('resetSettings')"
    />
    <Button
      v-if="showResetTemplate"
      variant="outline"
      size="sm"
      :label="$t('pdf-export-output-reset-template')"
      :title="$t('pdf-export-output-reset-template-hint')"
      @click="emit('resetTemplate')"
    />
  </AsideBlock>
</template>

<style module>
.margins {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  gap: calc(var(--spacing) * 2);
}

.margins-lock {
  grid-column: 3;
  grid-row: 1 / span 2;
  align-self: center;
}

.warning {
  max-width: 16rem;

  font-size: var(--text-sm);
}
</style>
