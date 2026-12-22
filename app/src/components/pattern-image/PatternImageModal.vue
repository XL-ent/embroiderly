<script setup lang="ts">
import { BlockUI, Button, Dialog, FormField, RadioGroup, useToast } from "@embroiderly/ui";

import { computed, onUnmounted, ref, shallowRef, useTemplateRef, watch } from "vue";

import { useFilePicker, useI18n } from "~/composables/";
import { ownPatternTitle, stripPatternExtension } from "~/lib/pattern/";
import { PatternImageRenderer } from "~/lib/pixi/";
import { pdfFileBaseName } from "~/pdf-export/lib/file-names/";
import { PAGE_IMAGE_DPI, withImageDpi } from "~/pdf-export/lib/image-export/";
import type { PageImageFormat } from "~/pdf-export/lib/image-export/";
import { readPatternMeta, suggestPatternMeta } from "~/pdf-export/lib/meta/";
import { LoggerService } from "~/services/";
import { useSettingsStore } from "~/settings/";
import { useEditorStateStore, usePatternFileStore, usePatternStore } from "~/stores/";

const emit = defineEmits<{ close: [] }>();

/** The longest side of the preview, in CSS pixels. */
const PREVIEW_SIZE = 480;

const { fluent } = useI18n();
const toast = useToast();
const filePicker = useFilePicker();
const editorStateStore = useEditorStateStore();
const patternFileStore = usePatternFileStore();
const settingsStore = useSettingsStore();
const { pattern } = usePatternStore();

const format = ref<PageImageFormat>("png");
const formatOptions = computed(() => [
  { label: fluent.$t("pattern-image-png"), value: "png" },
  { label: fluent.$t("pattern-image-jpeg"), value: "jpeg" },
]);

const previewRef = useTemplateRef("preview");
const renderer = shallowRef<PatternImageRenderer>();
const size = computed(() => renderer.value?.getSize());
const loading = ref(false);

let closed = false;
onUnmounted(() => {
  closed = true;
  renderer.value?.destroy();
});

function reportFailure(error: unknown) {
  LoggerService.error(`Failed to create the image of the pattern: ${error}`);
  toast.add({ color: "error", title: fluent.$t("pattern-image-failure") });
}

/** The area around the fabric (next to the rulers) has no color of its own, so it's white in JPEG. */
const background = computed(() => (format.value === "jpeg" ? "#ffffff" : undefined));

async function updatePreview() {
  loading.value = true;
  renderer.value?.destroy();
  renderer.value = undefined;
  try {
    const created = await PatternImageRenderer.create(pattern, {
      layerLayout: settingsStore.canvas.patternOptions.layerLayout,
      highlightedPaletteItem: editorStateStore.highlightSelectedColor
        ? editorStateStore.selectedPaletteItemIndex
        : undefined,
      showGaps: editorStateStore.showGaps,
      transparent: format.value === "png",
    });
    if (closed) return created.destroy();
    renderer.value = created;

    const { width, height } = created.getSize();
    const scale = Math.min(1, (PREVIEW_SIZE * devicePixelRatio) / Math.max(width, height));
    const canvas = await created.render({ cellSize: created.cellSize * scale, background: background.value });
    previewRef.value?.replaceChildren(canvas);
  } catch (error) {
    reportFailure(error);
  } finally {
    loading.value = false;
  }
}
watch(format, updatePreview, { immediate: true });

function suggestedFileName() {
  const tabTitle = patternFileStore.openedPatterns.find((p) => p.id === pattern.id)?.title ?? "";
  const { meta } = suggestPatternMeta(readPatternMeta(pattern.pdf.files), tabTitle, pattern.info.title);
  const base = pdfFileBaseName(meta.sku, ownPatternTitle(pattern.info.title) || stripPatternExtension(tabTitle));
  return `${base}-Chart.${format.value === "jpeg" ? "jpg" : "png"}`;
}

async function save() {
  if (!renderer.value || !size.value) return;
  const handle = await filePicker.save({
    suggestedName: suggestedFileName(),
    types: filePicker.filters[format.value],
    id: filePicker.ids.pattern,
  });
  if (!handle) return;

  loading.value = true;
  try {
    const canvas = await renderer.value.render({ background: background.value });
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, `image/${format.value}`, 0.95);
    });
    if (!blob) throw new Error("The image is too large");
    const image = withImageDpi(new Uint8Array(await blob.arrayBuffer()), format.value, PAGE_IMAGE_DPI);

    const writable = await handle.createWritable();
    // @ts-expect-error `Uint8Array` works just fine here.
    await writable.write(image);
    await writable.close();

    toast.add({ color: "success", duration: 4000, title: fluent.$t("pattern-image-saved", size.value) });
    emit("close");
  } catch (error) {
    reportFailure(error);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <Dialog :title="$t('pattern-image')" :class="$style.dialog">
    <template #body>
      <div :class="$style.root">
        <BlockUI :blocked="loading">
          <div ref="preview" :class="$style.preview" data-testid="pattern-image-preview"></div>
        </BlockUI>
        <p v-if="size" :class="$style.size">{{ $t("pattern-image-size", size) }}</p>

        <FormField :label="$t('pattern-image-format')" :description="$t('pattern-image-hint')">
          <RadioGroup v-model="format" :items="formatOptions" :disabled="loading" data-testid="pattern-image-format" />
        </FormField>
      </div>
    </template>
    <template #footer>
      <Button :label="$t('modal-cancel')" color="neutral" variant="outline" @click="emit('close')" />
      <Button
        icon="download"
        :loading="loading"
        :disabled="!renderer"
        :label="$t('pattern-image-save')"
        data-testid="pattern-image-save"
        @click="save"
      />
    </template>
  </Dialog>
</template>

<style module>
.dialog[data-slot="content"] {
  width: var(--container-2xl);
}

.root {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
}

.preview {
  display: flex;
  align-items: center;
  justify-content: center;

  height: min(480px, 50vh);

  > canvas {
    max-width: 100%;
    max-height: 100%;

    /* The checkerboard shows through where the image is transparent. */
    background: repeating-conic-gradient(#ccc 0% 25%, #fff 0% 50%) 50% / 16px 16px;
  }
}

.size {
  font-size: var(--text-sm);
  color: var(--text-color-muted);
  text-align: center;
}
</style>
