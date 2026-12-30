<script setup lang="ts">
import { Button, Dialog } from "@embroiderly/ui";

import { ref, toRaw } from "vue";

import { PatternInfo } from "~/lib/pattern/";

import PatternInfoForm from "./PatternInfoForm.vue";

const props = defineProps<{
  patternInfo: PatternInfo;
  /** The product code; the field is shown only when it is provided. */
  sku?: string;
  /** Whether the SKU was filled in automatically. */
  skuSuggested?: boolean;
  onSave?: (patternInfo: PatternInfo, sku?: string) => void | Promise<void>;
}>();
const emit = defineEmits<{ close: [] }>();

const patternInfo = ref<PatternInfo>(new PatternInfo(toRaw(props.patternInfo)));
const sku = ref(props.sku);

async function handleSave() {
  await props.onSave?.(patternInfo.value, sku.value);
  emit("close");
}
</script>

<template>
  <Dialog :title="$t('pattern-info')">
    <template #body>
      <PatternInfoForm v-model="patternInfo" v-model:sku="sku" :sku-suggested="skuSuggested" />
    </template>
    <template #footer>
      <Button :label="$t('modal-cancel')" color="neutral" variant="outline" @click="emit('close')" />
      <Button loading-auto :label="$t('modal-save')" @click="handleSave" />
    </template>
  </Dialog>
</template>
