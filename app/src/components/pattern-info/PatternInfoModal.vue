<script setup lang="ts">
import { Button, Dialog } from "@embroiderly/ui";

import { ref, toRaw } from "vue";

import { PatternInfo } from "~/lib/pattern/";
import type { PatternMeta } from "~/pdf-export/lib/meta/";

import PatternInfoForm from "./PatternInfoForm.vue";

const props = defineProps<{
  patternInfo: PatternInfo;
  /** Publishing metadata; the fields are shown only when it is provided. */
  patternMeta?: PatternMeta;
  /** Metadata fields that were filled in automatically. */
  suggested?: (keyof PatternMeta)[];
  onSave?: (patternInfo: PatternInfo, patternMeta?: PatternMeta) => void | Promise<void>;
}>();
const emit = defineEmits<{ close: [] }>();

const patternInfo = ref<PatternInfo>(new PatternInfo(toRaw(props.patternInfo)));
const patternMeta = ref<PatternMeta | undefined>(props.patternMeta ? { ...props.patternMeta } : undefined);

async function handleSave() {
  await props.onSave?.(patternInfo.value, patternMeta.value);
  emit("close");
}
</script>

<template>
  <Dialog :title="$t('pattern-info')">
    <template #body>
      <PatternInfoForm v-model="patternInfo" v-model:meta="patternMeta" :suggested="suggested" />
    </template>
    <template #footer>
      <Button :label="$t('modal-cancel')" color="neutral" variant="outline" @click="emit('close')" />
      <Button loading-auto :label="$t('modal-save')" @click="handleSave" />
    </template>
  </Dialog>
</template>
