<script setup lang="ts">
import { Button, Checkbox, FormField, InputNumber, RadioGroup } from "@embroiderly/ui";

import { computed } from "vue";

import { useI18n } from "~/composables/";

import type { PdfOutputSettings } from "../lib/settings/";

import AsideBlock from "./utils/AsideBlock.vue";

const settings = defineModel<PdfOutputSettings>({ required: true });
const { templateUsesSettings } = defineProps<{ templateUsesSettings: boolean }>();
const emit = defineEmits<{ resetTemplate: [] }>();

const { fluent } = useI18n();

const paperOptions = computed(() => [
  { label: fluent.$t("pdf-export-output-paper-a4"), value: "a4" },
  { label: fluent.$t("pdf-export-output-paper-us-letter"), value: "us-letter" },
  { label: fluent.$t("pdf-export-output-paper-fit"), value: "fit" },
]);

const isFitPaper = computed(() => settings.value.paper === "fit");

function update<K extends keyof PdfOutputSettings>(key: K, value: PdfOutputSettings[K]) {
  settings.value = { ...settings.value, [key]: value };
}
</script>

<template>
  <AsideBlock :title="$t('pdf-export-output')">
    <p v-if="!templateUsesSettings" :class="$style.warning">{{ $t("pdf-export-output-template-outdated") }}</p>

    <FormField :label="$t('pdf-export-output-paper')">
      <RadioGroup
        :model-value="settings.paper"
        :items="paperOptions"
        @update:model-value="update('paper', $event as PdfOutputSettings['paper'])"
      />
    </FormField>

    <Checkbox
      :model-value="isFitPaper ? false : settings.fitToPage"
      :disabled="isFitPaper"
      :label="$t('pdf-export-output-fit-to-page')"
      @update:model-value="update('fitToPage', $event as boolean)"
    />

    <FormField :label="$t('pdf-export-output-scale')" :description="$t('pdf-export-output-scale-description')">
      <InputNumber
        :model-value="settings.scale"
        :disabled="!isFitPaper && settings.fitToPage"
        :min="25"
        :max="400"
        :step="5"
        @update:model-value="update('scale', $event ?? 100)"
      />
    </FormField>

    <FormField :label="$t('pdf-export-output-margin')">
      <InputNumber
        :model-value="settings.margin"
        :min="5"
        :max="50"
        @update:model-value="update('margin', $event ?? 25)"
      />
    </FormField>

    <FormField :label="$t('pdf-export-output-label-size')">
      <InputNumber
        :model-value="settings.labelSize"
        :min="4"
        :max="16"
        @update:model-value="update('labelSize', $event ?? 8)"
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

    <Button
      variant="outline"
      size="sm"
      :label="$t('pdf-export-output-reset-template')"
      :title="$t('pdf-export-output-reset-template-hint')"
      @click="emit('resetTemplate')"
    />
  </AsideBlock>
</template>

<style module>
.warning {
  max-width: 16rem;

  font-size: var(--text-sm);
}
</style>
