<script setup lang="ts">
import { Button, Checkbox, FormField, Popover, RadioGroup } from "@embroiderly/ui";

import { computed, ref } from "vue";

import { useI18n } from "~/composables/";

import type { PageImageFormat } from "../lib/image-export/";

/** Saves the previewed page (or all pages) as images. */
const { totalPages = 1 } = defineProps<{
  totalPages?: number;
  loading: boolean;
  /** Several files need a folder, which not every platform can pick. */
  canExportAll: boolean;
}>();
const emit = defineEmits<{ export: [options: { format: PageImageFormat; allPages: boolean }] }>();

const { fluent } = useI18n();

const format = ref<PageImageFormat>("png");
const formatOptions = computed(() => [
  { label: fluent.$t("pdf-export-image-png"), value: "png" },
  { label: fluent.$t("pdf-export-image-jpeg"), value: "jpeg" },
]);

const allPages = ref(false);
</script>

<template>
  <Popover side="bottom" align="end">
    <Button
      variant="outline"
      icon="image"
      :loading="loading"
      :label="$t('pdf-export-image')"
      data-testid="pdf-image-export"
    />

    <template #content="{ close }">
      <div :class="$style.root">
        <FormField :label="$t('pdf-export-image-format')" :description="$t('pdf-export-image-hint')">
          <RadioGroup v-model="format" :items="formatOptions" data-testid="pdf-image-format" />
        </FormField>

        <Checkbox
          v-if="canExportAll && totalPages > 1"
          v-model="allPages"
          :label="$t('pdf-export-image-all-pages', { count: totalPages })"
          data-testid="pdf-image-all-pages"
        />

        <Button
          icon="download"
          :label="$t('pdf-export-image-save')"
          data-testid="pdf-image-save"
          @click="
            close();
            emit('export', { format, allPages: allPages && canExportAll && totalPages > 1 });
          "
        />
      </div>
    </template>
  </Popover>
</template>

<style module>
.root {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);

  width: var(--container-xs);
  padding: calc(var(--spacing) * 4);
}
</style>
