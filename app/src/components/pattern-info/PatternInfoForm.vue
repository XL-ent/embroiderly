<script setup lang="ts">
import { FormField, FormFieldSet, Input, Select, Textarea } from "@embroiderly/ui";

import { computed } from "vue";

import { useI18n } from "~/composables/";
import { PatternInfo } from "~/lib/pattern/";
import { PATTERN_MAX_LEVEL } from "~/pdf-export/lib/meta/";
import type { PatternMeta } from "~/pdf-export/lib/meta/";

const patternInfo = defineModel<PatternInfo>({ required: true });
/** Publishing metadata (SKU, collection, difficulty, materials, notes). Not shown when not provided. */
const patternMeta = defineModel<PatternMeta>("meta");
/** Which fields were filled in automatically, to tell the user to check them. */
defineProps<{ suggested?: (keyof PatternMeta)[] }>();

const { fluent } = useI18n();

const levelOptions = computed(() => [
  { label: fluent.$t("pattern-info-level-none"), value: "0" },
  ...Array.from({ length: PATTERN_MAX_LEVEL }, (_, i) => ({
    label: fluent.$t("pattern-info-level-option", { level: i + 1, max: PATTERN_MAX_LEVEL }),
    value: String(i + 1),
  })),
]);

function update<K extends keyof PatternMeta>(key: K, value: PatternMeta[K]) {
  if (!patternMeta.value) return;
  patternMeta.value = { ...patternMeta.value, [key]: value };
}
</script>

<template>
  <div :class="$style.root">
    <FormField :label="$t('pattern-info-title')">
      <Input v-model="patternInfo.title" data-testid="pattern-title-input" />
    </FormField>
    <FormField :label="$t('pattern-info-author')">
      <Input v-model="patternInfo.author" data-testid="pattern-author-input" />
    </FormField>
    <FormField :label="$t('pattern-info-copyright')">
      <Input v-model="patternInfo.copyright" data-testid="pattern-copyright-input" />
    </FormField>
    <FormField :label="$t('pattern-info-description')">
      <Textarea v-model="patternInfo.description" data-testid="pattern-description-textarea" autoresize />
    </FormField>

    <FormFieldSet v-if="patternMeta" :legend="$t('pattern-info-publishing')">
      <div :class="$style.root">
        <div :class="$style.row">
          <FormField
            :label="$t('pattern-info-sku')"
            :hint="suggested?.includes('sku') ? $t('pattern-info-suggested') : undefined"
          >
            <Input
              :model-value="patternMeta.sku"
              data-testid="pattern-sku-input"
              @update:model-value="update('sku', String($event ?? ''))"
            />
          </FormField>
          <FormField
            :label="$t('pattern-info-collection')"
            :hint="suggested?.includes('collection') ? $t('pattern-info-suggested') : undefined"
          >
            <Input
              :model-value="patternMeta.collection"
              data-testid="pattern-collection-input"
              @update:model-value="update('collection', String($event ?? ''))"
            />
          </FormField>
        </div>
        <FormField :label="$t('pattern-info-set')">
          <Input
            :model-value="patternMeta.set"
            data-testid="pattern-set-input"
            @update:model-value="update('set', String($event ?? ''))"
          />
        </FormField>
        <div :class="$style.row">
          <FormField :label="$t('pattern-info-level')">
            <Select
              :model-value="String(patternMeta.level)"
              :items="levelOptions"
              data-testid="pattern-level-select"
              @update:model-value="update('level', Number($event ?? 0))"
            />
          </FormField>
          <FormField :label="$t('pattern-info-level-label')">
            <Input
              :model-value="patternMeta.levelLabel"
              :placeholder="$t('pattern-info-level-label-placeholder')"
              data-testid="pattern-level-label-input"
              @update:model-value="update('levelLabel', String($event ?? ''))"
            />
          </FormField>
        </div>
        <FormField :label="$t('pattern-info-materials')">
          <Textarea
            :model-value="patternMeta.materials"
            autoresize
            data-testid="pattern-materials-textarea"
            @update:model-value="update('materials', String($event ?? ''))"
          />
        </FormField>
        <FormField :label="$t('pattern-info-notes')">
          <Textarea
            :model-value="patternMeta.notes"
            autoresize
            data-testid="pattern-notes-textarea"
            @update:model-value="update('notes', String($event ?? ''))"
          />
        </FormField>
      </div>
    </FormFieldSet>
  </div>
</template>

<style module>
.root {
  display: flex;
  flex-direction: column;
  row-gap: calc(var(--spacing) * 2);
}

.row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: calc(var(--spacing) * 2);
}
</style>
