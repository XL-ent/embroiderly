<script setup lang="ts">
import type { CropOptions } from "@embroiderly/image-import";

import { useElementSize } from "@vueuse/core";
import { computed, ref, useTemplateRef } from "vue";

type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** The crop area in source image pixels. */
const crop = defineModel<CropOptions>("crop", { required: true });
const props = withDefaults(
  defineProps<{
    /** The image URL. */
    src: string;
    /** The source image size in pixels. */
    imageSize: [number, number];
    /** How many times to stretch the image vertically, as in the resulting pattern. */
    stretch?: number;
    /** Whether a click picks a color instead of editing the crop area. */
    picking?: boolean;
    /** Whether the crop area is only shown, since the image is used for something else (see the slot). */
    readonly?: boolean;
    /** The CSS filter to preview the color adjustments. */
    filter?: string;
  }>(),
  { stretch: 1, filter: undefined },
);
const emit = defineEmits<{ pick: [x: number, y: number] }>();
/** An overlay of the image size. */
defineSlots<{ default?: () => unknown }>();

/** The smallest crop side in source pixels. */
const MIN_SIZE = 1;
/** How far (in screen pixels) the pointer must go to start a new area, so a click doesn't crop to a few pixels. */
const NEW_AREA_THRESHOLD = 4;
const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const container = useTemplateRef("container");
const { width: containerWidth, height: containerHeight } = useElementSize(container);

/** The horizontal scale from source pixels to screen pixels. */
const scale = computed(() => {
  const [w, h] = props.imageSize;
  if (!w || !h || !containerWidth.value || !containerHeight.value) return 0;
  return Math.min(containerWidth.value / w, containerHeight.value / (h * props.stretch));
});

const verticalScale = computed(() => scale.value * props.stretch);

const frameStyle = computed(() => ({
  width: `${props.imageSize[0] * scale.value}px`,
  height: `${props.imageSize[1] * verticalScale.value}px`,
}));
const cropStyle = computed(() => {
  const [w, h] = props.imageSize;
  const { x, y, width, height } = crop.value;
  return {
    left: `${(x / w) * 100}%`,
    top: `${(y / h) * 100}%`,
    width: `${(width / w) * 100}%`,
    height: `${(height / h) * 100}%`,
  };
});

/** Whether the crop area is the whole image. There is no room to move it, so dragging selects a new area instead. */
const isWhole = computed(() => {
  const [w, h] = props.imageSize;
  return crop.value.width === w && crop.value.height === h;
});

const frame = useTemplateRef("frame");

/** Converts pointer coordinates into source image pixels. */
function toImagePoint(e: PointerEvent): [number, number] {
  const rect = frame.value!.getBoundingClientRect();
  return [(e.clientX - rect.left) / scale.value, (e.clientY - rect.top) / verticalScale.value];
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

interface Drag {
  mode: "move" | "new" | Handle;
  start: [number, number];
  /** Whether the pointer has gone far enough to change the crop area. */
  started: boolean;
  initial: CropOptions;
}
const drag = ref<Drag | null>(null);

function onPointerDown(e: PointerEvent, mode?: Drag["mode"]) {
  if (e.button !== 0 || !scale.value) return;
  const point = toImagePoint(e);

  if (props.picking) {
    emit("pick", point[0], point[1]);
    return;
  }

  e.preventDefault();
  frame.value!.setPointerCapture(e.pointerId);
  const actualMode = !mode || (mode === "move" && isWhole.value) ? "new" : mode;
  drag.value = { mode: actualMode, start: point, started: actualMode !== "new", initial: { ...crop.value } };
}

function onPointerMove(e: PointerEvent) {
  if (!drag.value) return;

  const [imageWidth, imageHeight] = props.imageSize;
  const [px, py] = toImagePoint(e);
  const { mode, start, initial } = drag.value;

  if (!drag.value.started) {
    const distance = Math.hypot((px - start[0]) * scale.value, (py - start[1]) * verticalScale.value);
    if (distance < NEW_AREA_THRESHOLD) return;
    drag.value.started = true;
  }

  if (mode === "move") {
    const x = clamp(Math.round(initial.x + px - start[0]), 0, imageWidth - initial.width);
    const y = clamp(Math.round(initial.y + py - start[1]), 0, imageHeight - initial.height);
    crop.value = { ...initial, x, y };
    return;
  }

  // The edges of the crop area being dragged.
  let left = initial.x;
  let top = initial.y;
  let right = initial.x + initial.width;
  let bottom = initial.y + initial.height;

  const x = clamp(Math.round(px), 0, imageWidth);
  const y = clamp(Math.round(py), 0, imageHeight);

  if (mode === "new") {
    const sx = clamp(Math.round(start[0]), 0, imageWidth);
    const sy = clamp(Math.round(start[1]), 0, imageHeight);
    left = Math.min(sx, x);
    right = Math.max(sx, x);
    top = Math.min(sy, y);
    bottom = Math.max(sy, y);
    if (right - left < MIN_SIZE || bottom - top < MIN_SIZE) return;
  } else {
    if (mode.includes("w")) left = Math.min(x, right - MIN_SIZE);
    if (mode.includes("e")) right = Math.max(x, left + MIN_SIZE);
    if (mode.includes("n")) top = Math.min(y, bottom - MIN_SIZE);
    if (mode.includes("s")) bottom = Math.max(y, top + MIN_SIZE);
  }

  crop.value = { x: left, y: top, width: right - left, height: bottom - top };
}

function onPointerUp(e: PointerEvent) {
  if (!drag.value) return;
  frame.value!.releasePointerCapture(e.pointerId);
  drag.value = null;
}
</script>

<template>
  <div ref="container" :class="$style.container">
    <div
      ref="frame"
      :class="[$style.frame, { [$style.picking]: picking }]"
      :style="frameStyle"
      @pointerdown="onPointerDown($event)"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <img :src="src" alt="" draggable="false" :class="$style.image" :style="{ filter }" />
      <div
        data-testid="crop-area"
        :class="[$style.crop, { [$style.whole]: isWhole }]"
        :style="cropStyle"
        @pointerdown.stop="onPointerDown($event, 'move')"
      >
        <template v-if="!picking && !readonly">
          <span
            v-for="handle in HANDLES"
            :key="handle"
            :class="[$style.handle, $style[handle]]"
            @pointerdown.stop="onPointerDown($event, handle)"
          />
        </template>
      </div>
      <slot />
    </div>
  </div>
</template>

<style module>
.container {
  display: flex;
  align-items: center;
  justify-content: center;

  width: 100%;
  height: 100%;
  min-height: 0;
}

.frame {
  touch-action: none;

  cursor: crosshair;
  user-select: none;

  position: relative;

  overflow: hidden;

  /* A checkerboard shows the transparent parts of the image. */
  background-color: #fff;
  background-image:
    linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%);
  background-position:
    0 0,
    0 8px,
    8px -8px,
    -8px 0;
  background-size: 16px 16px;

  &.picking {
    cursor: copy;
  }
}

.image {
  pointer-events: none;

  display: block;

  width: 100%;
  height: 100%;
}

.crop {
  cursor: move;

  position: absolute;

  outline: 1px dashed #fff;
  box-shadow:
    0 0 0 1px rgb(0 0 0 / 60%),
    0 0 0 9999px rgb(0 0 0 / 45%);

  &.whole {
    cursor: crosshair;
  }

  .picking & {
    cursor: copy;
  }
}

.handle {
  position: absolute;

  width: 10px;
  height: 10px;
  border: 1px solid rgb(0 0 0 / 70%);

  background: #fff;
}

.nw,
.n,
.ne {
  top: 0;
}

.sw,
.s,
.se {
  bottom: 0;
}

.nw,
.w,
.sw {
  left: 0;
}

.ne,
.e,
.se {
  right: 0;
}

.n,
.s {
  cursor: ns-resize;

  left: calc(50% - 5px);
}

.e,
.w {
  cursor: ew-resize;

  top: calc(50% - 5px);
}

.nw,
.se {
  cursor: nwse-resize;
}

.ne,
.sw {
  cursor: nesw-resize;
}
</style>
