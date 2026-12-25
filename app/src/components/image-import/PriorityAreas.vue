<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef } from "vue";

import type { AreaPoint, PriorityArea } from "./state.ts";

/** The areas in source image pixels. */
const areas = defineModel<PriorityArea[]>("areas", { required: true });
const { imageSize, shape = undefined } = defineProps<{
  /** The source image size in pixels. */
  imageSize: [number, number];
  /** The shape to select areas with. Without it, the areas are only shown. */
  shape?: "rect" | "lasso";
}>();

/** How far (in screen pixels) the pointer must go to select an area, so a click doesn't leave a tiny one. */
const MIN_DISTANCE = 4;

const overlay = useTemplateRef("overlay");

/** The points of the area being selected: the opposite corners of a rectangle or the whole path of a lasso. */
const draft = shallowRef<AreaPoint[]>([]);
/** Whether the pointer has gone far enough to select an area. */
const started = ref(false);

const draftArea = computed<PriorityArea>(() => {
  if (!started.value) return [];
  if (shape !== "rect") return draft.value;
  const [[x0, y0], [x1, y1]] = [draft.value[0]!, draft.value.at(-1)!];
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
});

const shownAreas = computed(() => (draftArea.value.length > 0 ? [...areas.value, draftArea.value] : areas.value));

/** Converts pointer coordinates into source image pixels within the image. */
function toImagePoint(e: PointerEvent): AreaPoint {
  const rect = overlay.value!.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * imageSize[0];
  const y = ((e.clientY - rect.top) / rect.height) * imageSize[1];
  return [Math.min(Math.max(x, 0), imageSize[0]), Math.min(Math.max(y, 0), imageSize[1])];
}

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return;
  e.preventDefault();
  overlay.value!.setPointerCapture(e.pointerId);
  draft.value = [toImagePoint(e)];
  started.value = false;
}

function onPointerMove(e: PointerEvent) {
  if (draft.value.length === 0) return;
  const point = toImagePoint(e);

  if (!started.value) {
    const rect = overlay.value!.getBoundingClientRect();
    const [x, y] = draft.value[0]!;
    const dx = ((point[0] - x) / imageSize[0]) * rect.width;
    const dy = ((point[1] - y) / imageSize[1]) * rect.height;
    started.value = Math.hypot(dx, dy) >= MIN_DISTANCE;
  }

  draft.value = shape === "rect" ? [draft.value[0]!, point] : [...draft.value, point];
}

function onPointerUp() {
  if (hasSurface(draftArea.value)) areas.value = [...areas.value, draftArea.value];
  cancelDraft();
}

function cancelDraft() {
  draft.value = [];
  started.value = false;
}

/** Whether the area encloses anything, i.e. it isn't just a line. */
function hasSurface(area: PriorityArea) {
  const xs = area.map(([x]) => x);
  const ys = area.map(([, y]) => y);
  return area.length >= 3 && Math.max(...xs) > Math.min(...xs) && Math.max(...ys) > Math.min(...ys);
}
</script>

<template>
  <svg
    ref="overlay"
    data-testid="priority-areas"
    preserveAspectRatio="none"
    :viewBox="`0 0 ${imageSize[0]} ${imageSize[1]}`"
    :class="[$style.overlay, { [$style.selecting]: shape }]"
    @pointerdown.stop="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="cancelDraft"
  >
    <g v-for="(area, i) in shownAreas" :key="i">
      <polygon :points="area.join(' ')" :class="$style.area" />
      <polygon :points="area.join(' ')" :class="$style.dashes" />
    </g>
  </svg>
</template>

<style module>
.overlay {
  pointer-events: none;

  position: absolute;
  inset: 0;

  width: 100%;
  height: 100%;

  &.selecting {
    pointer-events: auto;
    cursor: crosshair;
  }
}

.area,
.dashes {
  stroke-width: 1.5px;
  vector-effect: non-scaling-stroke;
}

/* A dark line with white dashes over it is visible on any image. */
.area {
  fill: rgb(255 255 255 / 25%);
  fill-rule: evenodd;
  stroke: #000;
}

.dashes {
  fill: none;
  stroke: #fff;
  stroke-dasharray: 5 5;
}
</style>
