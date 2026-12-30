<script setup lang="ts">
import { FormField, Input, Textarea } from "@embroiderly/ui";

import { PatternInfo } from "~/lib/pattern/";

const patternInfo = defineModel<PatternInfo>({ required: true });
/** The product code. Not shown when not provided. */
const sku = defineModel<string>("sku");
/** Whether the SKU was filled in automatically, to tell the user to check it. */
defineProps<{ skuSuggested?: boolean }>();
</script>

<template>
  <div :class="$style.root">
    <FormField :label="$t('pattern-info-title')">
      <Input v-model="patternInfo.title" data-testid="pattern-title-input" />
    </FormField>
    <FormField :label="$t('pattern-info-description')">
      <Textarea v-model="patternInfo.description" data-testid="pattern-description-textarea" autoresize />
    </FormField>
    <FormField
      v-if="sku !== undefined"
      :label="$t('pattern-info-sku')"
      :hint="skuSuggested ? $t('pattern-info-suggested') : undefined"
    >
      <Input :model-value="sku" data-testid="pattern-sku-input" @update:model-value="sku = String($event ?? '')" />
    </FormField>
  </div>
</template>

<style module>
.root {
  display: flex;
  flex-direction: column;
  row-gap: calc(var(--spacing) * 2);
}
</style>
