<script setup lang="ts">
import { Button, DropdownMenu, FormField, Input, Select } from "@embroiderly/ui";
import type { DropdownMenuItem } from "@embroiderly/ui";

import { computed, ref, watch } from "vue";

import { useI18n } from "~/composables/";

import {
  BUILTIN_PDF_PRESET_ID,
  CUSTOM_PDF_PRESET_VALUE as CUSTOM_PRESET_VALUE,
  PDF_PRESET_SIZE_CATEGORIES,
  pdfPresetSizeCategory,
} from "../lib/presets/";
import type { PdfPreset, PdfPresetRule, PdfPresetSizeCategory } from "../lib/presets/";
import type { PdfPresetVersionInfo } from "../lib/presets/library.ts";

import AsideBlock from "./utils/AsideBlock.vue";

const props = defineProps<{
  /** The presets, in the order to show them (the ones that suit the pattern size first). */
  presets: PdfPreset[];
  /** IDs of the presets whose size rule suits the pattern. */
  matchingIds: string[];
  /** The preset of the pattern, if any. */
  active?: PdfPreset;
  /** How many output settings this pattern changed on top of the preset. */
  overrides: number;
  /** Whether this pattern changed the template of the preset. */
  templateOverride: boolean;
  /** The preset version the pattern was saved with, when the library has a newer one. */
  outdatedVersion?: number;
  versions: PdfPresetVersionInfo[];
  busy?: boolean;
}>();

const emit = defineEmits<{
  select: [id: string];
  update: [rule: PdfPresetRule];
  saveAsNew: [name: string, rule: PdfPresetRule];
  reset: [];
  import: [];
  export: [];
  rename: [name: string];
  duplicate: [name: string];
  delete: [];
  restore: [version: number];
}>();

const { fluent } = useI18n();

const isBuiltin = computed(() => props.active?.id === BUILTIN_PDF_PRESET_ID);

const name = ref("");
const rule = ref<PdfPresetRule>({ minSize: 0, maxSize: 0 });
watch(
  () => props.active,
  (preset) => {
    name.value = preset && !isBuiltin.value ? preset.name : "";
    rule.value = { ...(preset?.rule ?? { minSize: 0, maxSize: 0 }) };
  },
  { immediate: true },
);

const sizeCategory = computed(() => pdfPresetSizeCategory(rule.value));
const sizeCategoryOptions = computed(() => [
  ...(Object.keys(PDF_PRESET_SIZE_CATEGORIES) as PdfPresetSizeCategory[]).map((value) => ({
    label: fluent.$t("pdf-export-preset-size-option", { value }),
    value,
  })),
  // A rule with other bounds, e.g. typed in by an older version, stays as it is until another category is chosen.
  ...(sizeCategory.value === "custom"
    ? [
        {
          label: fluent.$t("pdf-export-preset-size-custom", { min: rule.value.minSize, max: rule.value.maxSize }),
          value: "custom",
        },
      ]
    : []),
]);

function setSizeCategory(value: string) {
  if (value in PDF_PRESET_SIZE_CATEGORIES)
    rule.value = { ...PDF_PRESET_SIZE_CATEGORIES[value as PdfPresetSizeCategory] };
}

const ruleChanged = computed(
  () =>
    !!props.active &&
    (rule.value.minSize !== props.active.rule.minSize || rule.value.maxSize !== props.active.rule.maxSize),
);
const hasChanges = computed(() => props.overrides > 0 || props.templateOverride);

const options = computed(() => [
  ...(props.active ? [] : [{ label: fluent.$t("pdf-export-preset-custom"), value: CUSTOM_PRESET_VALUE }]),
  ...props.presets.map((preset) => ({
    label:
      preset.id === BUILTIN_PDF_PRESET_ID
        ? fluent.$t("pdf-export-preset-builtin")
        : fluent.$t("pdf-export-preset-option", {
            name: preset.name,
            version: preset.version,
            matches: props.matchingIds.includes(preset.id) ? "yes" : "no",
          }),
    value: preset.id,
  })),
]);

const status = computed(() => {
  if (!props.active) return fluent.$t("pdf-export-preset-status-custom");
  if (!hasChanges.value) return fluent.$t("pdf-export-preset-status-same");
  return fluent.$t("pdf-export-preset-status-changed", {
    settings: props.overrides,
    template: props.templateOverride ? "yes" : "no",
  });
});

const menuItems = computed<DropdownMenuItem[][]>(() => [
  [
    { label: fluent.$t("pdf-export-preset-import"), onSelect: () => emit("import") },
    { label: fluent.$t("pdf-export-preset-export"), disabled: !props.active, onSelect: () => emit("export") },
  ],
  [
    {
      label: fluent.$t("pdf-export-preset-rename"),
      disabled: !props.active || isBuiltin.value || !name.value.trim() || name.value.trim() === props.active.name,
      onSelect: () => emit("rename", name.value.trim()),
    },
    {
      label: fluent.$t("pdf-export-preset-duplicate"),
      disabled: !props.active,
      onSelect: () => emit("duplicate", name.value.trim() || copyName()),
    },
    {
      label: fluent.$t("pdf-export-preset-versions"),
      disabled: !props.active || props.versions.length < 2,
      children: [
        props.versions.map((info) => ({
          label: fluent.$t("pdf-export-preset-version", {
            version: info.version,
            date: info.updatedAt ? new Date(info.updatedAt).toLocaleString() : "",
          }),
          disabled: info.version === props.active?.version,
          onSelect: () => emit("restore", info.version),
        })),
      ],
    },
  ],
  [
    {
      label: fluent.$t("pdf-export-preset-delete"),
      disabled: !props.active || isBuiltin.value,
      onSelect: () => emit("delete"),
    },
  ],
]);

function copyName() {
  return fluent.$t("pdf-export-preset-copy-name", { name: props.active?.name ?? "" });
}

function saveAsNew() {
  emit("saveAsNew", name.value.trim() && name.value.trim() !== props.active?.name ? name.value.trim() : copyName(), {
    ...rule.value,
  });
}
</script>

<template>
  <AsideBlock :title="$t('pdf-export-preset')">
    <div :class="$style.row">
      <Select
        :model-value="active?.id ?? CUSTOM_PRESET_VALUE"
        :items="options"
        :disabled="busy"
        data-testid="pdf-preset-select"
        :class="$style.grow"
        @update:model-value="emit('select', String($event ?? CUSTOM_PRESET_VALUE))"
      />
      <DropdownMenu :items="menuItems" :disabled="busy">
        <Button icon="menu" variant="outline" color="neutral" :title="$t('pdf-export-preset-more')" />
      </DropdownMenu>
    </div>

    <p :class="$style.status" data-testid="pdf-preset-status">{{ status }}</p>
    <p v-if="outdatedVersion !== undefined && active" :class="$style.status">
      {{ $t("pdf-export-preset-updated-since", { from: outdatedVersion, to: active.version }) }}
    </p>

    <div :class="$style.row">
      <Button
        size="sm"
        :label="$t('pdf-export-preset-update')"
        :title="isBuiltin ? $t('pdf-export-preset-builtin-readonly') : undefined"
        :disabled="busy || !active || isBuiltin || (!hasChanges && !ruleChanged)"
        data-testid="pdf-preset-update"
        @click="emit('update', { ...rule })"
      />
      <Button
        size="sm"
        variant="outline"
        :label="$t('pdf-export-preset-reset')"
        :disabled="busy || !active || !hasChanges"
        data-testid="pdf-preset-reset"
        @click="emit('reset')"
      />
    </div>

    <FormField :label="$t('pdf-export-preset-name')">
      <div :class="$style.row">
        <Input v-model="name" :class="$style.grow" data-testid="pdf-preset-name" />
        <Button
          size="sm"
          variant="outline"
          :label="$t('pdf-export-preset-save-as-new')"
          :disabled="busy"
          data-testid="pdf-preset-save-as-new"
          @click="saveAsNew"
        />
      </div>
    </FormField>

    <FormField :label="$t('pdf-export-preset-rule')" :description="$t('pdf-export-preset-rule-hint')">
      <Select
        :model-value="sizeCategory"
        :items="sizeCategoryOptions"
        :disabled="busy"
        data-testid="pdf-preset-size"
        @update:model-value="setSizeCategory(String($event))"
      />
    </FormField>
  </AsideBlock>
</template>

<style module>
.row {
  display: flex;
  gap: calc(var(--spacing) * 2);
  align-items: center;
}

.grow {
  flex: 1;

  min-width: 0;
}

.status {
  margin: 0;

  font-size: var(--text-sm);
  color: var(--text-color-muted);
}
</style>
