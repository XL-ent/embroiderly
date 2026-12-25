<script setup lang="ts">
import { ImageImportService } from "@embroiderly/image-import";
import type { AdjustmentOptions, BackgroundOptions, CropOptions, ImageImportOptions } from "@embroiderly/image-import";
import {
  BlockUI,
  Button,
  Checkbox,
  Dialog,
  FormField,
  InputFile,
  FormFieldSet,
  Icon,
  InputColor,
  InputDimensions,
  InputNumberSlider,
  Progress,
  Separator,
  useShortcuts,
  useToast,
} from "@embroiderly/ui";

import { useDebounceFn, useDropZone, useManualRefHistory, useMediaQuery } from "@vueuse/core";
import { isEqual } from "es-toolkit";
import {
  ref,
  reactive,
  onMounted,
  onUnmounted,
  computed,
  nextTick,
  shallowReactive,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";

import { PatternCanvas } from "~/components/canvas/";
import DialogWindowControls from "~/components/DialogWindowControls.vue";
import { useEditor, useI18n } from "~/composables/";
import { DisplayMode, DisplaySettings, Pattern } from "~/lib/pattern/";
import { LoggerService } from "~/services/";
import { openToolWindow } from "~/utils/tool-windows.ts";

import { PaletteSelect } from "../palette/";

import { detectBackgroundColor, hexToRgb, loadImagePixels, pickPixelColor, rgbToHex } from "./image-pixels.ts";
import ImageCropper from "./ImageCropper.vue";
import PriorityAreas from "./PriorityAreas.vue";
import type { ImageImportSettings, ImageImportState, PriorityArea } from "./state.ts";

interface ValueBounds {
  min: number;
  max: number;
}

const { initialState = undefined, detached = false } = defineProps<{
  /** The state taken over from another window. */
  initialState?: ImageImportState;
  /** Whether the dialog is shown in a window of its own. */
  detached?: boolean;
  /** Whether the result is being passed to the editor. */
  finishing?: boolean;
}>();
const emit = defineEmits<{ close: [patternBytes?: Uint8Array] }>();

/** The maximum palette size acceptable for quantization. */
const MAX_PALETTE_SIZE = 256;

const { files } = useEditor();
const { fluent } = useI18n();
const toast = useToast();

const service = new ImageImportService();

const isMobilePortrait = useMediaQuery("(max-width: 767px) and (orientation: portrait)");

const imageFile = ref<File>();
const imageDimensions = ref<[number, number]>([0, 0]);
const imageUrl = ref<string>();
/** The decoded source image, used to detect and pick the background color. */
const imagePixels = shallowRef<ImageData>();

/** What the preview area shows: the source image (to crop and pick the background) or the resulting pattern. */
const previewView = ref<"image" | "pattern">("pattern");

/** The crop area in source image pixels. The whole image means no cropping. */
const crop = ref<CropOptions>({ x: 0, y: 0, width: 0, height: 0 });
const isCropped = computed(() => {
  const [width, height] = imageDimensions.value;
  const c = crop.value;
  return c.x !== 0 || c.y !== 0 || c.width !== width || c.height !== height;
});
function resetCrop() {
  const [width, height] = imageDimensions.value;
  crop.value = { x: 0, y: 0, width, height };
}

const aspectRatioLocked = ref(true);
/** How many times the image is stretched vertically in the pattern. `1` keeps the image proportions. */
const stretch = ref(1);

/** Sets a pattern dimension chosen by the user. */
function setPatternSize(dimension: "width" | "height", value: number) {
  const { patternSize } = imageImportOptions;
  patternSize[dimension === "width" ? 0 : 1] = value;
  // While the proportions are locked, the size only scales, and the difference is just rounding.
  if (aspectRatioLocked.value || !patternSize[0] || !patternSize[1]) return;
  stretch.value = (patternSize[1] * crop.value.width) / (patternSize[0] * crop.value.height);
}

const removeBackground = ref(false);
const background = reactive({
  /** The background color as a hex string without `#`. */
  color: "FFFFFF",
  tolerance: 0.15,
  contiguous: true,
});

/** What the pointer does on the source image. */
const imageTool = ref<"crop" | "pick-background" | "priority-rect" | "priority-lasso">("crop");
const pickingBackground = computed(() => imageTool.value === "pick-background");
const priorityShape = computed(() => {
  if (imageTool.value === "priority-rect") return "rect";
  return imageTool.value === "priority-lasso" ? "lasso" : undefined;
});

const DEFAULT_PRIORITY_SHARE = 0.6;
/**
 * The areas whose colors are given priority, and the share of the palette for them.
 * The areas are replaced as a whole.
 */
const priority = shallowReactive<{ areas: PriorityArea[]; share: number }>({
  areas: [],
  share: DEFAULT_PRIORITY_SHARE,
});
const PRIORITY_TOOLS = [
  { tool: "priority-rect", icon: "select-rectangle", label: "image-import-priority-rect" },
  { tool: "priority-lasso", icon: "select-lasso", label: "image-import-priority-lasso" },
] as const;
/** Turns an area selection tool on, or off if it is already in use. */
function togglePriorityTool(tool: (typeof PRIORITY_TOOLS)[number]["tool"]) {
  const active = previewView.value === "image" && imageTool.value === tool;
  imageTool.value = active ? "crop" : tool;
  previewView.value = "image";
}
function removeLastPriorityArea() {
  priority.areas = priority.areas.slice(0, -1);
}

const ADJUSTMENTS = ["brightness", "contrast", "saturation"] as const;
/** The color adjustments of the source image. */
const adjustments = reactive<AdjustmentOptions>({ brightness: 0, contrast: 0, saturation: 0 });
const isAdjusted = computed(() => ADJUSTMENTS.some((key) => adjustments[key] !== 0));
/** Shows the adjustments on the source image. The order and formulas are the same as in the import session. */
const adjustmentsFilter = computed(() => {
  if (!isAdjusted.value) return undefined;
  const { brightness, contrast, saturation } = adjustments;
  return `brightness(${1 + brightness}) contrast(${1 + contrast}) saturate(${1 + saturation})`;
});
function resetAdjustments() {
  for (const key of ADJUSTMENTS) adjustments[key] = 0;
}

const imageHint = computed(() => {
  if (pickingBackground.value) return "image-import-background-pick-hint";
  return priorityShape.value ? "image-import-priority-drag-hint" : "image-import-crop-drag-hint";
});

function showView(view: "image" | "pattern") {
  previewView.value = view;
  // The area selection tools stay on, so more areas can be added after looking at the pattern.
  if (view === "pattern" && pickingBackground.value) imageTool.value = "crop";
}

/** Shows the image to crop it; pressed again after the area is selected, shows the cropped pattern. */
function toggleCropping() {
  const finished = previewView.value === "image" && imageTool.value === "crop" && isCropped.value;
  imageTool.value = "crop";
  showView(finished ? "pattern" : "image");
}

function startPickingBackground() {
  imageTool.value = pickingBackground.value ? "crop" : "pick-background";
  if (pickingBackground.value) previewView.value = "image";
}

function onImagePick(x: number, y: number) {
  imageTool.value = "crop";
  if (!imagePixels.value) return;
  const color = pickPixelColor(imagePixels.value, x, y);
  if (!color) return;
  background.color = rgbToHex(color);
  removeBackground.value = true;
}

/** The settings from another window, until they are applied to the image from there. */
let settingsToRestore = initialState?.image?.settings;

watch(imageFile, async (file) => {
  if (!file) return;
  await loadImageFile(file);
});

const { isOverDropZone } = useDropZone(useTemplateRef("drop-zone"), {
  onDrop(files) {
    const file = files?.[0];
    if (file) loadImageFile(file);
  },
});

async function loadImageFile(file: File) {
  try {
    const { width, height } = await service.start(new Uint8Array(await file.arrayBuffer()));

    imageFile.value = file;
    imageDimensions.value = [width, height];
    crop.value = { x: 0, y: 0, width, height };
    resetAdjustments();
    priority.areas = [];
    priority.share = DEFAULT_PRIORITY_SHARE;
    stretch.value = 1;
    aspectRatioLocked.value = true;

    if (imageUrl.value) URL.revokeObjectURL(imageUrl.value);
    imageUrl.value = URL.createObjectURL(file);

    imagePixels.value = undefined;
    void detectImageBackground(file, !settingsToRestore);

    imageImportOptions.patternSize = [Math.round(width * 0.1), Math.round(height * 0.1)];
    if (settingsToRestore) {
      settingsSnapshot.value = settingsToRestore;
      settingsToRestore = undefined;
    }
    await resetHistory();
  } catch (err) {
    LoggerService.error(`Failed to load image file: ${err}`);
    toast.add({ color: "error", title: fluent.$t("error"), duration: 3000 });
  }
}

/** Decodes the image pixels and, if asked, guesses its background color (the most common color on the edges). */
async function detectImageBackground(file: File, detectColor: boolean) {
  try {
    const pixels = await loadImagePixels(file);
    if (imageFile.value !== file) return;
    imagePixels.value = pixels;
    if (!detectColor) return;
    const detected = detectBackgroundColor(pixels);
    if (detected) background.color = rgbToHex(detected);
    // The detected color is a part of the initial state, not a user change.
    if (!historyChanged()) await resetHistory();
  } catch (err) {
    LoggerService.error(`Failed to decode image pixels: ${err}`);
  }
}

// Keep the pattern proportional to the crop area (including the stretch chosen by the user) when it changes.
watch(
  () => [crop.value.width, crop.value.height] as const,
  ([width, height], [oldWidth, oldHeight]) => {
    // Undo/redo restores the pattern size together with the crop area.
    if (restoringHistory) return;
    if (!width || !height || (width === oldWidth && height === oldHeight)) return;
    const patternWidth = Math.min(Math.max(imageImportOptions.patternSize[0], 1), width);
    const patternHeight = Math.min(Math.max(Math.round((patternWidth * height * stretch.value) / width), 1), height);
    imageImportOptions.patternSize = [patternWidth, patternHeight];
  },
);

onUnmounted(() => {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value);
});

const selectedPalette = ref(initialState?.palette ?? "system/DMC");
const selectedPaletteBytes = ref<Uint8Array | null>(null);
const selectedPaletteSize = ref(1);

const applyDithering = ref(true);
const imageImportOptions = reactive<ImageImportSettings["options"]>({
  patternSize: [0, 0],
  paletteSize: 32,
  quantization: {
    samplingFactor: 1,
  },
  dithering: {
    errorDiffusion: 0.875,
  },
});

const patternSizeBounds = computed<{ width: ValueBounds; height: ValueBounds }>(() => {
  const width = { min: 1, max: crop.value.width };
  const height = { min: 1, max: crop.value.height };
  return { width, height };
});
const paletteSizeBounds = computed<ValueBounds>(() => {
  return { min: 1, max: Math.min(selectedPaletteSize.value, MAX_PALETTE_SIZE) };
});

const imageImportOptionsValid = computed(() => {
  function checkValueInBounds(value: number, bounds: ValueBounds): boolean {
    return value >= bounds.min && value <= bounds.max;
  }

  const { patternSize, paletteSize, quantization, dithering } = imageImportOptions;

  // Validate pattern dimensions.
  if (!checkValueInBounds(patternSize[0], patternSizeBounds.value.width)) return false;
  if (!checkValueInBounds(patternSize[1], patternSizeBounds.value.height)) return false;

  // Validate palette size.
  if (!checkValueInBounds(paletteSize, paletteSizeBounds.value)) return false;

  // Validate background options.
  if (removeBackground.value && !checkValueInBounds(background.tolerance, { min: 0, max: 1 })) return false;

  // Validate priority options.
  if (!checkValueInBounds(priority.share, { min: 0, max: 1 })) return false;

  // Validate quantization options.
  if (!checkValueInBounds(quantization.samplingFactor, { min: 0, max: 1 })) return false;

  // Validate dithering options.
  if (applyDithering.value && !checkValueInBounds(dithering!.errorDiffusion, { min: 0, max: 1 })) return false;

  return true;
});

// === Undo/redo of the import settings ===

let restoringHistory = false;
const settingsSnapshot = computed<ImageImportSettings>({
  get: () => ({
    crop: { ...crop.value },
    stretch: stretch.value,
    aspectRatioLocked: aspectRatioLocked.value,
    removeBackground: removeBackground.value,
    background: { ...background },
    adjustments: { ...adjustments },
    priority: { ...priority },
    options: JSON.parse(JSON.stringify(imageImportOptions)) as typeof imageImportOptions,
    applyDithering: applyDithering.value,
  }),
  set: (snapshot) => {
    restoringHistory = true;
    crop.value = { ...snapshot.crop };
    stretch.value = snapshot.stretch;
    aspectRatioLocked.value = snapshot.aspectRatioLocked;
    removeBackground.value = snapshot.removeBackground;
    Object.assign(background, snapshot.background);
    Object.assign(adjustments, snapshot.adjustments);
    Object.assign(priority, snapshot.priority);
    Object.assign(imageImportOptions, JSON.parse(JSON.stringify(snapshot.options)));
    applyDithering.value = snapshot.applyDithering;
    // Let the watchers see the restored values before reacting to changes again.
    void nextTick(() => (restoringHistory = false));
  },
});

const history = useManualRefHistory(settingsSnapshot, { clone: true });

/** Whether the current settings differ from the last history record. */
function historyChanged() {
  return !isEqual(settingsSnapshot.value, history.last.value.snapshot);
}

/** Starts the history from the current settings (a new image is loaded). */
async function resetHistory() {
  await nextTick();
  // `commit` makes the current settings the last record; `clear` drops everything before it.
  history.commit();
  history.clear();
}

// Drags and slider moves become one step once the settings stop changing for a moment.
const commitHistory = useDebounceFn(() => {
  if (!restoringHistory && historyChanged()) history.commit();
}, 300);
watch(settingsSnapshot, () => void commitHistory(), { deep: true });

function undo() {
  // Commit a pending change first, so undo returns to the state before it.
  if (historyChanged()) history.commit();
  history.undo();
}

const dialogRef = useTemplateRef<InstanceType<typeof Dialog>>("dialog");
// Bound to the dialog, so the shortcuts don't reach the pattern behind it.
useShortcuts(
  {
    "Control+Z": () => undo(),
    "Control+Shift+Z": () => history.redo(),
    "Control+Y": () => history.redo(),
  },
  { target: () => dialogRef.value?.contentRef?.$el ?? null },
);

const preview = shallowRef<{ bytes: Uint8Array; pattern: Pattern } | null>(null);
const importing = ref(false);

let currentRequest: Promise<Uint8Array> | null = null;
const updatePreview = useDebounceFn(
  async () => {
    if (!imageImportOptionsValid.value) return;

    const backgroundOptions: BackgroundOptions | null = removeBackground.value
      ? { color: hexToRgb(background.color), tolerance: background.tolerance, contiguous: background.contiguous }
      : null;
    const options: ImageImportOptions = {
      ...imageImportOptions,
      dithering:
        applyDithering.value && imageImportOptions.dithering!.errorDiffusion > 0 ? imageImportOptions.dithering : null,
      crop: isCropped.value ? { ...crop.value } : null,
      background: backgroundOptions,
      adjustments: isAdjusted.value ? { ...adjustments } : null,
      priority: priority.areas.length > 0 ? { ...priority } : null,
    };

    importing.value = true;

    const request = service.getPreview(selectedPaletteBytes.value!, options);
    currentRequest = request;

    try {
      const bytes = await request;
      if (request !== currentRequest) return;

      preview.value = { bytes, pattern: Pattern.deserialize(bytes) };
      preview.value.pattern.displaySettings = new DisplaySettings({
        grid: preview.value.pattern.displaySettings.grid,
        displayMode: DisplayMode.Solid,
        showSymbols: false,
        showGrid: false,
        showRulers: false,
      });
    } finally {
      if (request === currentRequest) importing.value = false;
    }
  },
  100,
  { maxWait: 500 },
);

watch(
  [
    imageFile,
    selectedPaletteBytes,
    imageImportOptions,
    applyDithering,
    crop,
    removeBackground,
    background,
    adjustments,
    priority,
  ],
  () => updatePreview(),
  { flush: "post", deep: true },
);

onUnmounted(() => service.destroy());

async function selectPalette(group: string, name: string) {
  selectedPalette.value = `${group}/${name}`;
  selectedPaletteBytes.value = await files.loadPalette(group, name);
}

onMounted(() => {
  const image = initialState?.image;
  // @ts-expect-error `Uint8Array` works just fine here.
  if (image) imageFile.value = new File([image.content], image.name, { type: image.type });
});

const canDetach = __TAURI__ && !detached;
const detaching = ref(false);
/** Continues the import in a window of its own. */
async function detach() {
  detaching.value = true;
  try {
    const file = imageFile.value;
    await openToolWindow({
      kind: "image-import",
      state: {
        palette: selectedPalette.value,
        image: file && {
          name: file.name,
          type: file.type,
          content: new Uint8Array(await file.arrayBuffer()),
          settings: settingsSnapshot.value,
        },
      },
    });
    emit("close");
  } catch (error) {
    LoggerService.error(`Failed to move the image import to a new window: ${error}`);
    toast.add({ color: "error", title: fluent.$t("tool-window-open-failure") });
  } finally {
    detaching.value = false;
  }
}
</script>

<template>
  <Dialog ref="dialog" fullscreen :dismissible="false" :title="$t('image-import')" :class="$style.dialog">
    <template v-if="canDetach" #headerActions>
      <Button
        icon="window-move"
        color="neutral"
        variant="outline"
        :loading="detaching"
        :label="$t('tool-window-open')"
        data-testid="image-import-detach"
        @click="detach"
      />
    </template>
    <template #close>
      <Button icon="close" color="neutral" variant="outline" :label="$t('image-import-close')" />
    </template>
    <template #headerTrailing><DialogWindowControls /></template>

    <template #body>
      <div :class="[$style.layout, { [$style.portrait]: isMobilePortrait }]">
        <div :class="$style.options">
          <InputFile v-model="imageFile" accept=".png, .jpg, .jpeg, .webp" :class="$style.file" />

          <InputDimensions
            v-model:aspect-ratio-locked="aspectRatioLocked"
            :width="imageImportOptions.patternSize[0]"
            :height="imageImportOptions.patternSize[1]"
            :width-field-options="{ label: $t('fabric-width') }"
            :height-field-options="{ label: $t('fabric-height') }"
            :width-input-options="{ increment: false, decrement: false, ...patternSizeBounds.width }"
            :height-input-options="{ increment: false, decrement: false, ...patternSizeBounds.height }"
            :aspect-ratio="crop.width / (crop.height * stretch)"
            @update:width="setPatternSize('width', $event!)"
            @update:height="setPatternSize('height', $event!)"
          />

          <FormFieldSet :legend="$t('image-import-crop')" :class="$style.fieldset">
            <div :class="$style.hint">
              {{
                isCropped
                  ? $t("image-import-crop-area", { width: crop.width, height: crop.height })
                  : $t("image-import-crop-hint")
              }}
            </div>
            <div :class="$style.row">
              <Button
                :label="$t('image-import-crop-edit')"
                size="sm"
                variant="outline"
                color="neutral"
                :disabled="!imageFile"
                @click="toggleCropping"
              />
              <Button
                :label="$t('image-import-crop-reset')"
                size="sm"
                variant="ghost"
                color="neutral"
                :disabled="!isCropped"
                @click="resetCrop"
              />
            </div>
          </FormFieldSet>

          <FormFieldSet :legend="$t('image-import-adjustments')" :class="$style.fieldset">
            <FormField v-for="key in ADJUSTMENTS" :key="key" :label="$t(`image-import-adjustments-${key}`)">
              <InputNumberSlider
                v-model="adjustments[key]"
                :min="-1"
                :max="1"
                :step="0.01"
                :disabled="!imageFile"
                :format-options="{ style: 'percent', maximumFractionDigits: 0 }"
              />
            </FormField>
            <Button
              :label="$t('image-import-adjustments-reset')"
              size="sm"
              variant="ghost"
              color="neutral"
              :disabled="!isAdjusted"
              @click="resetAdjustments"
            />
          </FormFieldSet>

          <FormFieldSet :legend="$t('image-import-background')" :class="$style.fieldset">
            <Checkbox v-model="removeBackground" :label="$t('image-import-background-remove')" />

            <FormField :label="$t('image-import-background-color')">
              <div :class="$style.row">
                <InputColor v-model="background.color" :disabled="!removeBackground" />
                <Button
                  square
                  size="md"
                  :variant="pickingBackground ? 'solid' : 'outline'"
                  color="neutral"
                  :disabled="!imageFile"
                  :title="$t('image-import-background-pick')"
                  :aria-label="$t('image-import-background-pick')"
                  @click="startPickingBackground"
                >
                  <template #leading><Icon name="eyedropper" /></template>
                </Button>
              </div>
            </FormField>

            <FormField :label="$t('image-import-background-tolerance')">
              <InputNumberSlider
                v-model="background.tolerance"
                :min="0"
                :max="1"
                :step="0.01"
                :disabled="!removeBackground"
                :format-options="{ style: 'percent', maximumFractionDigits: 0 }"
              />
            </FormField>

            <Checkbox
              v-model="background.contiguous"
              :disabled="!removeBackground"
              :label="$t('image-import-background-contiguous')"
            />
          </FormFieldSet>

          <FormField :label="$t('image-import-palette')">
            <PaletteSelect
              variant="subtle"
              :initial-palette="selectedPalette"
              @palette-selected="selectPalette"
              @palette-loaded="(palette) => (selectedPaletteSize = palette.length)"
            />
          </FormField>

          <FormField :label="$t('image-import-palette-size')">
            <InputNumberSlider v-model="imageImportOptions.paletteSize" v-bind="paletteSizeBounds" />
          </FormField>

          <FormFieldSet :legend="$t('image-import-priority')" :class="$style.fieldset">
            <div :class="$style.hint">
              {{
                priority.areas.length > 0
                  ? $t("image-import-priority-areas", { count: priority.areas.length })
                  : $t("image-import-priority-hint")
              }}
            </div>
            <div :class="$style.row">
              <Button
                v-for="{ tool, icon, label } in PRIORITY_TOOLS"
                :key="tool"
                square
                size="md"
                :variant="previewView === 'image' && imageTool === tool ? 'solid' : 'outline'"
                color="neutral"
                :disabled="!imageFile"
                :title="$t(label)"
                :aria-label="$t(label)"
                :aria-pressed="previewView === 'image' && imageTool === tool"
                @click="togglePriorityTool(tool)"
              >
                <template #leading><Icon :name="icon" /></template>
              </Button>
              <Button
                :label="$t('image-import-priority-undo')"
                size="sm"
                variant="ghost"
                color="neutral"
                :disabled="priority.areas.length === 0"
                @click="removeLastPriorityArea"
              />
            </div>

            <FormField :label="$t('image-import-priority-share')">
              <InputNumberSlider
                v-model="priority.share"
                :min="0"
                :max="1"
                :step="0.01"
                :disabled="priority.areas.length === 0"
                :format-options="{ style: 'percent', maximumFractionDigits: 0 }"
              />
            </FormField>
          </FormFieldSet>

          <FormFieldSet :legend="$t('image-import-quant')" :class="$style.fieldset">
            <FormField :label="$t('image-import-quant-sampling')">
              <InputNumberSlider
                v-model="imageImportOptions.quantization.samplingFactor"
                :min="0"
                :max="1"
                :step="0.001"
                :format-options="{ style: 'percent', maximumFractionDigits: 1 }"
              />
            </FormField>
          </FormFieldSet>

          <FormFieldSet :legend="$t('image-import-dither')" :class="$style.fieldset">
            <Checkbox v-model="applyDithering" :label="$t('image-import-dither-enable')" />

            <FormField :label="$t('image-import-dither-error')">
              <InputNumberSlider
                v-model="imageImportOptions.dithering!.errorDiffusion"
                :min="0"
                :max="1"
                :step="0.001"
                :format-options="{ style: 'percent', maximumFractionDigits: 1 }"
              />
            </FormField>
          </FormFieldSet>
        </div>

        <Separator decorative :orientation="isMobilePortrait ? 'horizontal' : 'vertical'" size="sm" />

        <BlockUI
          ref="drop-zone"
          :blocked="(importing && previewView === 'pattern') || isOverDropZone"
          :class="$style.preview"
        >
          <Progress v-if="importing" size="sm" :class="$style.progress" />

          <div v-if="imageUrl" :class="$style['view-switch']">
            <Button
              :label="$t('image-import-view-image')"
              size="sm"
              color="neutral"
              :variant="previewView === 'image' ? 'soft' : 'ghost'"
              @click="showView('image')"
            />
            <Button
              :label="$t('image-import-view-pattern')"
              size="sm"
              color="neutral"
              :variant="previewView === 'pattern' ? 'soft' : 'ghost'"
              @click="showView('pattern')"
            />
            <span v-if="previewView === 'image'" :class="$style.hint">
              {{ $t(imageHint) }}
            </span>
          </div>

          <ImageCropper
            v-if="imageUrl"
            v-show="previewView === 'image'"
            v-model:crop="crop"
            :src="imageUrl"
            :image-size="imageDimensions"
            :stretch="stretch"
            :picking="pickingBackground"
            :filter="adjustmentsFilter"
            :readonly="!!priorityShape"
            :class="$style.cropper"
            @pick="onImagePick"
          >
            <PriorityAreas v-model:areas="priority.areas" :image-size="imageDimensions" :shape="priorityShape" />
          </ImageCropper>

          <PatternCanvas
            v-show="previewView === 'pattern' || !imageUrl"
            :pattern="preview?.pattern"
            :texture-manager-options="{ outlineStitches: false }"
            :class="[$style.canvas, { [$style.hidden]: !imageImportOptionsValid }]"
          />

          <div v-if="preview" :class="$style.properties">
            {{
              $t("image-import-pattern-properties", {
                paletteSize: preview.pattern.palette.length,
                totalStitches: preview.pattern.layers.items.reduce((acc, layer) => acc + layer.fullstitches.length, 0),
              })
            }}
          </div>
        </BlockUI>
      </div>
    </template>

    <template #footer>
      <Button :label="$t('modal-cancel')" color="neutral" variant="outline" @click="emit('close')" />
      <Button
        :label="$t('image-import-import-image')"
        :loading="finishing"
        :disabled="!imageImportOptionsValid || !preview"
        @click="emit('close', preview?.bytes)"
      />
    </template>
  </Dialog>
</template>

<style module>
.dialog[data-slot="content"] > [data-slot="body"] {
  padding: 0;
}

.layout {
  display: flex;

  height: 100%;

  &.portrait {
    flex-direction: column;
  }
}

.options {
  overflow-y: auto;
  flex-shrink: 0;

  width: calc(var(--spacing) * 80);
  padding: calc(var(--spacing) * 4);

  > :not(:last-child) {
    margin-block-end: calc(var(--spacing) * 2);
  }

  .portrait > & {
    width: 100%;
    max-height: 25%;
  }

  @media (width >= 40rem) {
    padding: calc(var(--spacing) * 6);
  }
}

.file[data-slot="base"] {
  width: 100%;
}

.fieldset {
  width: 100%;

  > :not(:last-child) {
    margin-block-end: calc(var(--spacing) * 2);
  }
}

.preview {
  display: flex;
  flex: 1;
  flex-direction: column;

  min-width: 0;
  min-height: 0;
}

.progress[data-slot="base"] {
  position: absolute;
  top: 0;

  border-radius: 0;
}

.canvas {
  flex: 1;

  min-height: 0;

  &.hidden {
    display: none;
  }
}

.row {
  display: flex;
  gap: calc(var(--spacing) * 2);
  align-items: center;
}

.hint {
  font-size: var(--text-sm);
  color: var(--text-color-muted);
}

.view-switch {
  display: flex;
  gap: calc(var(--spacing) * 1);
  align-items: center;

  padding: calc(var(--spacing) * 1) calc(var(--spacing) * 2);
  border-bottom: 1px solid var(--border-color-default);

  .hint {
    margin-inline-start: calc(var(--spacing) * 2);
  }
}

.cropper {
  flex: 1;

  padding: calc(var(--spacing) * 4);
}

.properties {
  padding-block: calc(var(--spacing) * 1);
  padding-inline: calc(var(--spacing) * 2);
  border-top: 1px solid var(--border-color-default);

  font-size: var(--text-sm);
}
</style>
