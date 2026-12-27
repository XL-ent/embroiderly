<script setup lang="ts">
import { Button, Dialog, FormField, Input, Select, useToast } from "@embroiderly/ui";

import { computed, onMounted, ref, shallowRef, watch } from "vue";

import { useFilePicker, useI18n } from "~/composables/";
import { PatternInfo, ownPatternTitle, stripPatternExtension } from "~/lib/pattern/";
import { readPatternMeta, suggestPatternMeta } from "~/pdf-export/lib/meta/";
import { ensureWritable, loadWorkFolder, saveWorkFolder } from "~/pdf-export/lib/studio/files.ts";
import {
  collectionTitle,
  createPatternFile,
  findPatternPlace,
  matchCollection,
  newCollectionFolder,
  readWorkFolder,
} from "~/pdf-export/lib/studio/work-folder.ts";
import type { PatternPlace, WorkFolder } from "~/pdf-export/lib/studio/work-folder.ts";
import { LoggerService } from "~/services/";
import { usePatternFileStore, usePatternStore } from "~/stores/";

/** `elsewhere` means that the user doesn't want the collection folder. */
export type SaveToCollectionResult = { handle: FileSystemFileHandle; path: string } | "elsewhere" | undefined;

const props = defineProps<{
  patternId: string;
  /** The file the pattern is already saved in: a copy goes to the collection folder. */
  currentFile?: string;
}>();
const emit = defineEmits<{ close: [result?: SaveToCollectionResult] }>();

/** Values of the select which aren't folders: a folder can't have such a name. */
const NO_COLLECTION = "/none";
const NEW_COLLECTION = "/new";

const { fluent } = useI18n();
const toast = useToast();
const filePicker = useFilePicker();
const patternStore = usePatternStore();
const patternFileStore = usePatternFileStore();

const loading = ref(true);
const work = shallowRef<WorkFolder>();

const sku = ref("");
const title = ref("");
const collection = ref<string | number | undefined>(NO_COLLECTION);
const newCollection = ref("");
/** The collection follows the SKU until the user chooses it. */
const collectionChosen = ref(false);
let savedCollection = "";
let initialTitle = "";

const noCollectionFolder = computed(() => fluent.$t("save-to-collection-none"));
const collectionFolders = computed(
  () => work.value?.collections.map(({ name }) => name).filter((name) => name !== noCollectionFolder.value) ?? [],
);
const collectionOptions = computed(() => [
  ...collectionFolders.value.map((name) => ({ label: name, value: name })),
  { label: noCollectionFolder.value, value: NO_COLLECTION },
  { label: fluent.$t("save-to-collection-new"), value: NEW_COLLECTION },
]);
const collectionFolder = computed(() => {
  if (collection.value === NO_COLLECTION) return noCollectionFolder.value;
  return collection.value === NEW_COLLECTION ? newCollection.value : String(collection.value ?? "");
});

function suggestCollectionFolder() {
  if (collectionChosen.value) return;
  const found = matchCollection(collectionFolders.value, savedCollection, sku.value);
  newCollection.value = found ? "" : newCollectionFolder(savedCollection, sku.value);
  collection.value = found ?? (newCollection.value ? NEW_COLLECTION : NO_COLLECTION);
}

const place = shallowRef<PatternPlace>();
let lastSearch = 0;
watch([work, sku, title, collectionFolder], async () => {
  const search = ++lastSearch;
  place.value = undefined;
  if (!work.value || !collectionFolder.value.trim() || !(sku.value.trim() || title.value.trim())) return;
  try {
    const found = await findPatternPlace(work.value, {
      collection: collectionFolder.value,
      sku: sku.value,
      title: title.value,
    });
    if (search === lastSearch && found.collection) place.value = found;
  } catch (error) {
    if (search === lastSearch) reportFailure(error);
  }
});
watch(sku, suggestCollectionFolder);

const path = computed(() =>
  work.value && place.value
    ? [work.value.root.name, place.value.collection, place.value.folder, place.value.file].join(" › ")
    : undefined,
);

function reportFailure(error: unknown) {
  LoggerService.error(`Failed to save to the collection folder: ${error}`);
  const description = error instanceof Error ? error.message : String(error);
  toast.add({ color: "error", duration: 8000, title: fluent.$t("save-to-collection-failed"), description });
}

onMounted(async () => {
  try {
    const pattern = await patternFileStore.getPattern(props.patternId);
    const tabTitle = patternFileStore.openedPatterns.find((p) => p.id === props.patternId)?.title ?? "";
    const { meta } = suggestPatternMeta(readPatternMeta(pattern.pdf.files), tabTitle, pattern.info.title);
    sku.value = meta.sku;
    savedCollection = meta.collection;
    initialTitle = ownPatternTitle(pattern.info.title) || ownPatternTitle(stripPatternExtension(tabTitle));
    title.value = initialTitle;

    const root = await loadWorkFolder();
    if (root && (await ensureWritable(root))) work.value = await readWorkFolder(root);
  } catch (error) {
    // The folder was moved or deleted: the user can choose it again.
    LoggerService.warn(`Failed to open the common folder: ${error}`);
  } finally {
    suggestCollectionFolder();
    loading.value = false;
  }
});

async function chooseRoot() {
  const root = await filePicker.directory();
  if (!root) return;
  try {
    work.value = await readWorkFolder(root);
    await saveWorkFolder(root);
    collectionChosen.value = false;
    suggestCollectionFolder();
  } catch (error) {
    reportFailure(error);
  }
}

/** Keeps what was typed here in the pattern, so that the export doesn't ask for it again. */
async function updatePattern(folder: string) {
  // Only the active pattern can be edited.
  if (patternStore.pattern.id !== props.patternId) return;
  const { info, pdf } = patternStore.pattern;
  const newTitle = title.value.trim();
  if (newTitle && newTitle !== initialTitle) {
    await patternStore.updatePatternInfo(new PatternInfo({ ...info, title: newTitle }));
  }
  const meta = readPatternMeta(pdf.files);
  const keepCollection =
    collection.value === NO_COLLECTION || (meta.collection && matchCollection([folder], meta.collection, ""));
  await patternStore.updatePatternMeta({
    ...meta,
    sku: sku.value.trim() || meta.sku,
    collection: keepCollection ? meta.collection : collectionTitle(folder),
  });
}

async function save() {
  if (!work.value || !place.value || place.value.taken) return;
  const { root } = work.value;
  const target = place.value;
  try {
    const handle = await createPatternFile(root, target);
    if (!handle) {
      // The file has appeared since the folder was read.
      work.value = await readWorkFolder(root);
      return;
    }
    await updatePattern(target.collection);
    emit("close", { handle, path: [root.name, target.collection, target.folder].join(" › ") });
  } catch (error) {
    reportFailure(error);
  }
}
</script>

<template>
  <Dialog
    :title="$t('save-to-collection')"
    :description="
      currentFile ? $t('save-to-collection-copy-hint', { file: currentFile }) : $t('save-to-collection-hint')
    "
  >
    <template #body>
      <div :class="$style.root">
        <FormField :label="$t('save-to-collection-root')" :help="work ? undefined : $t('save-to-collection-root-hint')">
          <div :class="$style.folder">
            <span v-if="work" data-testid="save-to-collection-root">{{ work.root.name }}</span>
            <Button
              :label="work ? $t('save-to-collection-root-change') : $t('save-to-collection-root-choose')"
              :color="work ? 'neutral' : 'primary'"
              variant="outline"
              :disabled="loading"
              data-testid="save-to-collection-choose-root"
              @click="chooseRoot"
            />
          </div>
        </FormField>

        <template v-if="work">
          <div :class="$style.row">
            <FormField :label="$t('pattern-info-sku')">
              <Input v-model="sku" data-testid="save-to-collection-sku" />
            </FormField>
            <FormField :label="$t('pattern-info-title')">
              <Input v-model="title" data-testid="save-to-collection-title" />
            </FormField>
          </div>
          <FormField :label="$t('pattern-info-collection')">
            <Select
              v-model="collection"
              :items="collectionOptions"
              data-testid="save-to-collection-collection"
              @update:model-value="collectionChosen = true"
            />
          </FormField>
          <FormField v-if="collection === NEW_COLLECTION" :label="$t('save-to-collection-new-name')">
            <Input
              v-model="newCollection"
              data-testid="save-to-collection-new-name"
              @update:model-value="collectionChosen = true"
            />
          </FormField>

          <p v-if="place?.taken" :class="$style.taken" role="alert" data-testid="save-to-collection-taken">
            {{ $t("save-to-collection-taken", { folder: place.taken }) }}
          </p>
          <p v-else-if="path" :class="$style.path" data-testid="save-to-collection-path">{{ path }}</p>
        </template>
      </div>
    </template>
    <template #footer>
      <Button
        :label="currentFile ? $t('save-to-collection-keep') : $t('save-to-collection-elsewhere')"
        color="neutral"
        variant="ghost"
        data-testid="save-to-collection-elsewhere"
        @click="emit('close', 'elsewhere')"
      />
      <Button :label="$t('modal-cancel')" color="neutral" variant="outline" @click="emit('close')" />
      <Button
        loading-auto
        :disabled="!place || !!place.taken"
        :label="$t('modal-save')"
        data-testid="save-to-collection-save"
        @click="save"
      />
    </template>
  </Dialog>
</template>

<style module>
.root {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
}

.row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: calc(var(--spacing) * 3);
}

.folder {
  display: flex;
  gap: calc(var(--spacing) * 3);
  align-items: center;
  justify-content: space-between;
}

.path,
.taken {
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}

.path {
  color: var(--text-color-muted);
}

.taken {
  color: var(--color-error);
}
</style>
