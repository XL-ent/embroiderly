<script setup lang="ts">
import { Button, Dialog } from "@embroiderly/ui";

import { ref, toRaw } from "vue";

import { PatternInfo } from "~/lib/pattern/";
import { PATTERN_IMAGE_KINDS, createPatternImageAsset } from "~/pdf-export/lib/meta/";
import type { PatternImageChanges, PatternImageKind, PatternMeta } from "~/pdf-export/lib/meta/";

import type { PatternImageSource } from "./PatternImageField.vue";
import PatternInfoForm from "./PatternInfoForm.vue";

type PatternImages = Record<PatternImageKind, PatternImageSource | null>;

const props = defineProps<{
  patternInfo: PatternInfo;
  /** Publishing metadata; the fields are shown only when it is provided. */
  patternMeta?: PatternMeta;
  /** The current images of the pattern (QR code, cover, ...). */
  patternImages?: Partial<PatternImages>;
  /** Metadata fields that were filled in automatically. */
  suggested?: (keyof PatternMeta)[];
  onSave?: (patternInfo: PatternInfo, patternMeta?: PatternMeta, images?: PatternImageChanges) => void | Promise<void>;
}>();
const emit = defineEmits<{ close: [] }>();

const initialImages = Object.fromEntries(
  PATTERN_IMAGE_KINDS.map((kind) => [kind, props.patternImages?.[kind] ?? null]),
) as PatternImages;

const patternInfo = ref<PatternInfo>(new PatternInfo(toRaw(props.patternInfo)));
const patternMeta = ref<PatternMeta | undefined>(props.patternMeta ? { ...props.patternMeta } : undefined);
const images = ref<PatternImages>({ ...initialImages });

async function handleSave() {
  const changes: PatternImageChanges = {};
  const meta = patternMeta.value ? { ...patternMeta.value } : undefined;
  for (const kind of PATTERN_IMAGE_KINDS) {
    const image = images.value[kind];
    if (image === initialImages[kind]) continue;
    if (image) {
      const asset = createPatternImageAsset(kind, image.name, image.content);
      changes[kind] = { action: "set", asset };
      if (meta) meta[kind] = asset.fileName;
    } else {
      changes[kind] = { action: "remove" };
      if (meta) meta[kind] = "";
    }
  }
  await props.onSave?.(patternInfo.value, meta, changes);
  emit("close");
}
</script>

<template>
  <Dialog :title="$t('pattern-info')">
    <template #body>
      <PatternInfoForm
        v-model="patternInfo"
        v-model:meta="patternMeta"
        v-model:images="images"
        :suggested="suggested"
      />
    </template>
    <template #footer>
      <Button :label="$t('modal-cancel')" color="neutral" variant="outline" @click="emit('close')" />
      <Button loading-auto :label="$t('modal-save')" @click="handleSave" />
    </template>
  </Dialog>
</template>
