<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import { onMounted, onUnmounted, useTemplateRef, watch } from "vue";

import { PatternEvent, snapGuide } from "~/lib/pattern/";
import type { DisplaySettings, GuideAxis, Guides, LineStitch, NodeStitch, Pattern } from "~/lib/pattern/";
import { PatternApplication } from "~/lib/pixi/";
import type { ColorPreview, FloatingPreview } from "~/lib/pixi/";
import type { SelectionMask } from "~/lib/selection/";
import { ToolEvent } from "~/lib/types/";
import type {
  PatternOptions,
  RenderOptions,
  RulerEventDetail,
  TextureManagerOptions,
  ToolEventDetail,
  TransformEventDetail,
  ViewportOptions,
} from "~/lib/types/";

export interface PatternCanvasProps {
  pattern?: Pattern;
  renderOptions?: RenderOptions;
  viewportOptions?: ViewportOptions;
  textureManagerOptions?: TextureManagerOptions;
  patternOptions?: PatternOptions;
  /** The palette item to highlight by fading stitches of all other colors. */
  highlightedPaletteItem?: number;
  /** Whether to show fabric-colored gaps between stitches. */
  showGaps?: boolean;
  /** The selected cells to outline. */
  selection?: SelectionMask;
  /** Whether to draw only the outline of the selection, so it doesn't tint the colors. */
  selectionOutlineOnly?: boolean;
  /** The fragment floating over the pattern (being moved or pasted). */
  floating?: FloatingPreview;
  /** Other colors to show for the crosses of a layer. */
  colorPreview?: ColorPreview;
  /** Whether the pattern is edited here: guides can be placed on the rulers, the wheel emits `wheel-step` with `Ctrl` and `tool-step` with `Shift`. */
  editable?: boolean;
  /** Whether to keep the zoom and position when the pattern is replaced with another one of the same size. */
  keepZoom?: boolean;
}

export interface PatternCanvasEmits {
  (event: "tool-main-action", detail: ToolEventDetail): void;
  (event: "tool-anti-action", detail: ToolEventDetail): void;
  (event: "tool-release", detail: ToolEventDetail): void;
  (event: "transform", detail: TransformEventDetail): void;
  (event: "wheel-step", step: 1 | -1): void;
  (event: "tool-step", step: 1 | -1): void;
  (event: "update-guides", guides: Guides): void;
}

const props = defineProps<PatternCanvasProps>();
const emit = defineEmits<PatternCanvasEmits>();

const canvas = useTemplateRef("canvas");

const patternApplication = new PatternApplication();

let patternAbortController: AbortController | undefined;
/** The last known zoom and position, to restore the look of zoom-dependent parts after the pattern view is re-created. */
let currentTransform: TransformEventDetail | undefined;
function updatePatternView(pattern: Pattern, { fit = true }: { fit?: boolean } = {}) {
  if (!patternApplication.initialized) return;

  patternAbortController?.abort();
  patternAbortController = new AbortController();

  const patternView = patternApplication.setView(pattern, { fit });
  if (props.patternOptions?.layerLayout) patternView.layerLayout = props.patternOptions.layerLayout;
  patternView.setHighlightedPaletteItem(props.highlightedPaletteItem);
  patternView.setShowGaps(props.showGaps ?? false);
  patternView.setGuides(pattern.guides);
  if (currentTransform) patternView.adjustZoom(currentTransform.scale, currentTransform.bounds);
  patternView.setSelection(props.selection, { tint: !props.selectionOutlineOnly });
  patternView.setFloatingPreview(props.floating);
  if (props.colorPreview) patternView.setColorPreview(props.colorPreview);

  const { signal } = patternAbortController;

  pattern.addEventListener(
    PatternEvent.UpdateReferenceImage,
    (e) => {
      const image = (e as CustomEvent).detail;
      if (image) patternView.setReferenceImage(image);
      else patternView.removeReferenceImage();
    },
    { signal },
  );
  pattern.addEventListener(
    PatternEvent.UpdateReferenceImageSettings,
    (e) => (patternView.referenceImageSettings = (e as CustomEvent).detail),
    { signal },
  );

  pattern.addEventListener(
    PatternEvent.UpdateFabric,
    (e) => {
      patternView.setFabric((e as CustomEvent).detail);
      patternApplication.updatePatternSize();
    },
    { signal },
  );
  pattern.addEventListener(PatternEvent.UpdateGrid, (e) => patternView.setGrid((e as CustomEvent).detail), {
    signal,
  });

  pattern.addEventListener(PatternEvent.UpdateGuides, (e) => patternView.setGuides((e as CustomEvent).detail), {
    signal,
  });

  pattern.addEventListener(
    PatternEvent.AddStitch,
    (e) => {
      const { layerIndex, stitch } = (e as CustomEvent).detail;
      patternView.addStitch(stitch, layerIndex);
    },
    { signal },
  );
  pattern.addEventListener(
    PatternEvent.RemoveStitch,
    (e) => {
      const { layerIndex, stitch } = (e as CustomEvent).detail;
      patternView.removeStitch(stitch, layerIndex);
    },
    { signal },
  );

  pattern.addEventListener(
    PatternEvent.AddLayer,
    (e) => {
      patternView.addLayer((e as CustomEvent).detail.index);
    },
    { signal },
  );
  pattern.addEventListener(
    PatternEvent.RemoveLayer,
    (e) => {
      patternView.removeLayer((e as CustomEvent).detail);
    },
    { signal },
  );
  pattern.addEventListener(
    PatternEvent.UpdateLayerVisibility,
    (e) => {
      const { layerIndex } = (e as CustomEvent).detail;
      patternView.updateLayerVisibility(layerIndex);
    },
    { signal },
  );
  pattern.addEventListener(
    PatternEvent.MoveLayer,
    () => {
      patternView.reorderLayers();
    },
    { signal },
  );

  pattern.addEventListener(
    PatternEvent.UpdateDisplayMode,
    (e) => patternView.setDisplayMode((e as CustomEvent).detail),
    { signal },
  );
  pattern.addEventListener(
    PatternEvent.UpdateDisplaySettings,
    (e) => patternView.setDisplaySettings((e as CustomEvent).detail),
    { signal },
  );

  pattern.addEventListener(
    PatternEvent.SetPaletteItemSymbol,
    (e) => patternView.updatePaletteItemSymbol((e as CustomEvent).detail.palindex),
    { signal },
  );
  pattern.addEventListener(
    PatternEvent.SetPaletteItemThread,
    (e) => patternView.updatePaletteItemColor((e as CustomEvent).detail.palindex),
    { signal },
  );

  // Stitches got other palette indexes (a color was removed, merged or restored) or many stitches changed at once,
  // so re-render the whole pattern. A single change emits several events, so the re-render is batched.
  let reindexScheduled = false;
  const scheduleRebuild = () => {
    if (reindexScheduled) return;
    reindexScheduled = true;
    queueMicrotask(() => {
      if (signal.aborted) return;
      updatePatternView(pattern, { fit: false });
    });
  };
  pattern.addEventListener(PatternEvent.ReindexPaletteItems, scheduleRebuild, { signal });
  pattern.addEventListener(PatternEvent.RebuildStitches, scheduleRebuild, { signal });
}

watch(
  () => props.pattern,
  (pattern, oldPattern) => {
    if (!pattern || pattern.id === oldPattern?.id) return;
    const sameSize =
      pattern.fabric.width === oldPattern?.fabric.width && pattern.fabric.height === oldPattern.fabric.height;
    updatePatternView(pattern, { fit: !(props.keepZoom && sameSize) });
  },
);

watch(
  () => props.patternOptions?.layerLayout,
  (layerLayout) => {
    if (!patternApplication.view) return;
    if (layerLayout) patternApplication.view.layerLayout = layerLayout;
  },
);

watch(
  () => props.highlightedPaletteItem,
  (palindex) => patternApplication.view?.setHighlightedPaletteItem(palindex),
);
watch(
  () => [props.selection, props.selectionOutlineOnly] as const,
  ([mask, outlineOnly]) => patternApplication.view?.setSelection(mask, { tint: !outlineOnly }),
);
watch(
  () => props.floating,
  (preview) => patternApplication.view?.setFloatingPreview(preview),
);
watch(
  () => props.colorPreview,
  (preview) => patternApplication.view?.setColorPreview(preview),
);
watch(
  () => props.showGaps,
  (value) => patternApplication.view?.setShowGaps(value ?? false),
);
watch(
  () => props.editable,
  (value) => (patternApplication.editable = value),
  { immediate: true },
);

/** The guide being dragged. */
let guideDrag: { axis: GuideAxis; from: number | undefined; grabOffset: number } | undefined;

/**
 * Handles guides on the rulers: a press on a guide grabs it, a press elsewhere adds a new one, and then it follows the mouse.
 * A guide dragged off the fabric or pressed with the right button is removed.
 */
useEventListener<CustomEvent<RulerEventDetail>>(patternApplication, ToolEvent.Ruler, (e) => {
  const { view } = patternApplication;
  if (!props.pattern || !view) return;
  const { phase, axis, position, scale, erase } = e.detail;
  const { guides, fabric } = props.pattern;

  if (phase === "press") {
    const from = view.findGuideHandle(axis, position);
    if (erase) {
      if (from !== undefined) emit("update-guides", guides.move(axis, from, undefined));
      return;
    }
    guideDrag = { axis, from, grabOffset: from === undefined ? 0 : from - position };
  }
  if (!guideDrag) return;

  const length = axis === "vertical" ? fabric.width : fabric.height;
  const to = snapGuide(position + guideDrag.grabOffset, length, scale);
  if (phase === "press" || phase === "drag") {
    view.setGuides(guides.move(axis, guideDrag.from, to));
    return;
  }

  if (phase === "release" && to !== guideDrag.from) emit("update-guides", guides.move(axis, guideDrag.from, to));
  else view.setGuides(guides);
  guideDrag = undefined;
});
useEventListener<CustomEvent<1 | -1>>(patternApplication, ToolEvent.WheelStep, (e) => emit("wheel-step", e.detail));
useEventListener<CustomEvent<1 | -1>>(patternApplication, ToolEvent.ToolStep, (e) => emit("tool-step", e.detail));

useEventListener<CustomEvent<ToolEventDetail>>(patternApplication, ToolEvent.ToolMainAction, (e) => {
  emit("tool-main-action", e.detail);
});
useEventListener<CustomEvent<ToolEventDetail>>(patternApplication, ToolEvent.ToolAntiAction, (e) => {
  emit("tool-anti-action", e.detail);
});
useEventListener<CustomEvent<ToolEventDetail>>(patternApplication, ToolEvent.ToolRelease, (e) => {
  emit("tool-release", e.detail);
});
useEventListener<CustomEvent<TransformEventDetail>>(patternApplication, ToolEvent.Transform, (e) => {
  currentTransform = e.detail;
  patternApplication.view?.adjustZoom(e.detail.scale, e.detail.bounds);
  emit("transform", e.detail);
});

defineExpose({
  setCanvasZoom: patternApplication.setZoom.bind(patternApplication),

  setDisplaySettings: (value: DisplaySettings) => patternApplication.view?.setDisplaySettings(value),

  getReferenceImageSettings: () => patternApplication.view?.referenceImageSettings,
  blurReferenceImage: () => patternApplication.view?.blurReferenceImage(),
  focusReferenceImage: () => patternApplication.view?.focusReferenceImage(),

  drawLineHint: (stitch: LineStitch) => patternApplication.view?.drawLineHint(stitch),
  drawNodeHint: (stitch: NodeStitch) => patternApplication.view?.drawNodeHint(stitch),
  clearHint: () => patternApplication.view?.clearHint(),
  setSelectionPreview: (points: { x: number; y: number }[] | undefined, closed?: boolean) =>
    patternApplication.view?.setSelectionPreview(points, closed),
});

onMounted(async () => {
  await patternApplication.init(canvas.value!, {
    render: props.renderOptions,
    viewport: props.viewportOptions,
    textureManager: props.textureManagerOptions,
  });
  if (props.pattern) updatePatternView(props.pattern);
});

onUnmounted(() => {
  patternAbortController?.abort();
  patternApplication.destroy();
});
</script>

<template>
  <canvas ref="canvas"></canvas>
</template>
