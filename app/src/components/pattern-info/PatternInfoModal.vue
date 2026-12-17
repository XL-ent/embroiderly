<script setup lang="ts">
import { Button, Dialog } from "@embroiderly/ui";

import { ref, toRaw } from "vue";

import { PatternInfo } from "~/lib/pattern/";
import { createPatternQrAsset } from "~/pdf-export/lib/meta/";
import type { PatternMeta, PatternQrChange } from "~/pdf-export/lib/meta/";

import PatternInfoForm from "./PatternInfoForm.vue";

const props = defineProps<{
  patternInfo: PatternInfo;
  /** Publishing metadata; the fields are shown only when it is provided. */
  patternMeta?: PatternMeta;
  /** The current QR code image of the pattern, if any. */
  patternQr?: { name: string; content: Uint8Array } | null;
  /** Metadata fields that were filled in automatically. */
  suggested?: (keyof PatternMeta)[];
  onSave?: (patternInfo: PatternInfo, patternMeta?: PatternMeta, qr?: PatternQrChange) => void | Promise<void>;
}>();
const emit = defineEmits<{ close: [] }>();

const patternInfo = ref<PatternInfo>(new PatternInfo(toRaw(props.patternInfo)));
const patternMeta = ref<PatternMeta | undefined>(props.patternMeta ? { ...props.patternMeta } : undefined);
const patternQr = ref(props.patternQr ?? null);

async function handleSave() {
  let qrChange: PatternQrChange = { action: "keep" };
  let meta = patternMeta.value;
  if (patternQr.value !== (props.patternQr ?? null)) {
    if (patternQr.value) {
      const asset = createPatternQrAsset(patternQr.value.name, patternQr.value.content);
      qrChange = { action: "set", asset };
      if (meta) meta = { ...meta, qr: asset.fileName };
    } else {
      qrChange = { action: "remove" };
      if (meta) meta = { ...meta, qr: "" };
    }
  }
  await props.onSave?.(patternInfo.value, meta, qrChange);
  emit("close");
}
</script>

<template>
  <Dialog :title="$t('pattern-info')">
    <template #body>
      <PatternInfoForm v-model="patternInfo" v-model:meta="patternMeta" v-model:qr="patternQr" :suggested="suggested" />
    </template>
    <template #footer>
      <Button :label="$t('modal-cancel')" color="neutral" variant="outline" @click="emit('close')" />
      <Button loading-auto :label="$t('modal-save')" @click="handleSave" />
    </template>
  </Dialog>
</template>
