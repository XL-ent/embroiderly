<script setup lang="ts">
import { Button, FormField } from "@embroiderly/ui";

import { onUnmounted, ref, watch } from "vue";

import { useFilePicker } from "~/composables/";

/** An image picked for the pattern: its source file name and content. */
export interface PatternImageSource {
  name: string;
  content: Uint8Array;
}

const image = defineModel<PatternImageSource | null>({ default: null });
const {
  label,
  description = undefined,
  testid,
} = defineProps<{
  label: string;
  description?: string;
  testid: string;
}>();

const filePicker = useFilePicker();

const url = ref<string>();
watch(
  image,
  (value) => {
    if (url.value) URL.revokeObjectURL(url.value);
    const type = value?.name.toLowerCase().endsWith(".svg") ? "image/svg+xml" : undefined;
    // @ts-expect-error `Uint8Array` works just fine here.
    url.value = value ? URL.createObjectURL(new Blob([value.content], { type })) : undefined;
  },
  { immediate: true },
);
onUnmounted(() => url.value && URL.revokeObjectURL(url.value));

function clear() {
  image.value = null;
}

async function pick() {
  const handle = await filePicker.open({
    types: [{ description: "Images", accept: { "image/*": [".png", ".jpg", ".jpeg", ".svg"] } }],
    id: filePicker.ids.image,
  });
  if (!handle) return;
  const file = await handle.getFile();
  image.value = { name: file.name, content: new Uint8Array(await file.arrayBuffer()) };
}
</script>

<template>
  <FormField :label="label" :description="description">
    <div :class="$style.root">
      <img v-if="url" :src="url" alt="" :class="$style.image" :data-testid="`${testid}-image`" />
      <Button
        size="sm"
        variant="outline"
        :label="image ? $t('pattern-info-image-replace') : $t('pattern-info-image-choose')"
        :data-testid="`${testid}-choose`"
        @click="pick"
      />
      <Button
        v-if="image"
        size="sm"
        variant="outline"
        color="neutral"
        :label="$t('pattern-info-image-remove')"
        :data-testid="`${testid}-remove`"
        @click="clear"
      />
    </div>
  </FormField>
</template>

<style module>
.root {
  display: flex;
  gap: calc(var(--spacing) * 2);
  align-items: center;
}

.image {
  width: 4rem;
  height: 4rem;

  object-fit: contain;
  background-color: var(--color-white);
}
</style>
