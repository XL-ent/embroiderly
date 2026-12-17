<script setup lang="ts">
import { FormField, FormFieldSet, Input, InputColor, InputNumber, Select, Switch, Textarea } from "@embroiderly/ui";

import { computed } from "vue";

import { useI18n } from "~/composables/";

import { coercePdfDesignValue } from "../lib/design/";
import type { PdfDesignField, PdfDesignGroup, PdfDesignValue, PdfDesignValues } from "../lib/design/";

import AsideBlock from "./utils/AsideBlock.vue";

/**
 * The design fields of the template: texts, pictures, sizes and switches,
 * declared by the template in `template-fields.json`.
 */
const values = defineModel<PdfDesignValues>({ required: true });
const { groups, images } = defineProps<{
  groups: PdfDesignGroup[];
  /** The images among the template assets, for the picture fields. */
  images: string[];
}>();

const { fluent } = useI18n();

const NO_IMAGE = "__none__";
const imageOptions = computed(() => [
  { label: fluent.$t("pdf-export-design-no-image"), value: NO_IMAGE },
  ...images.map((name) => ({ label: name, value: name })),
]);

function valueOf(field: PdfDesignField): PdfDesignValue {
  return values.value[field.key] ?? field.default;
}

function update(field: PdfDesignField, value: unknown) {
  const coerced = coercePdfDesignValue(field, value);
  if (coerced === undefined || coerced === valueOf(field)) return;
  values.value = { ...values.value, [field.key]: coerced };
}

function label(field: PdfDesignField) {
  return field.unit ? `${field.label}, ${field.unit}` : field.label;
}
</script>

<template>
  <AsideBlock :title="$t('pdf-export-design')" data-testid="pdf-design">
    <p :class="$style.hint">{{ $t("pdf-export-design-hint") }}</p>

    <FormFieldSet v-for="group in groups" :key="group.label" :legend="group.label">
      <template v-for="field in group.fields" :key="field.key">
        <Switch
          v-if="field.type === 'toggle'"
          :model-value="valueOf(field) as boolean"
          :label="field.label"
          :data-testid="`pdf-design-${field.key}`"
          @update:model-value="update(field, $event)"
        />
        <FormField v-else :label="label(field)" :description="field.description">
          <Textarea
            v-if="field.type === 'textarea'"
            :model-value="valueOf(field) as string"
            :rows="4"
            :data-testid="`pdf-design-${field.key}`"
            @update:model-value="update(field, $event)"
          />
          <InputNumber
            v-else-if="field.type === 'number'"
            :model-value="valueOf(field) as number"
            :min="field.min"
            :max="field.max"
            :step="field.step ?? 1"
            :format-options="{ maximumFractionDigits: 2 }"
            :data-testid="`pdf-design-${field.key}`"
            @update:model-value="update(field, $event ?? field.default)"
          />
          <Select
            v-else-if="field.type === 'select'"
            :model-value="valueOf(field) as string"
            :items="field.options ?? []"
            :data-testid="`pdf-design-${field.key}`"
            @update:model-value="update(field, String($event))"
          />
          <Select
            v-else-if="field.type === 'image'"
            :model-value="(valueOf(field) as string) || NO_IMAGE"
            :items="imageOptions"
            :data-testid="`pdf-design-${field.key}`"
            @update:model-value="update(field, $event === NO_IMAGE ? '' : String($event))"
          />
          <InputColor
            v-else-if="field.type === 'color'"
            :model-value="valueOf(field) as string"
            :data-testid="`pdf-design-${field.key}`"
            @update:model-value="update(field, $event)"
          />
          <Input
            v-else
            :model-value="valueOf(field) as string"
            :data-testid="`pdf-design-${field.key}`"
            @update:model-value="update(field, $event)"
          />
        </FormField>
      </template>
    </FormFieldSet>
  </AsideBlock>
</template>

<style module>
.hint {
  max-width: 16rem;

  font-size: var(--text-sm);
}
</style>
