<script lang="ts" setup>
import { ContextMenu, useToast } from "@embroiderly/ui";
import type { ContextMenuItem, ToolSelectItem } from "@embroiderly/ui";

import { computedAsync, useKeyModifier } from "@vueuse/core";
import { computed, shallowRef, useTemplateRef, watch } from "vue";

import { PatternCanvas } from "~/components/canvas/";
import type { PatternCanvasProps } from "~/components/canvas/";
import { useEditor, useFilePicker, useI18n, usePaletteTransfer, useToolItems } from "~/composables/";
import { useToolbarItems } from "~/composables/useToolbarItems.ts";
import type { Pattern } from "~/lib/pattern/";
import { FullStitchKind, Guides, orderPaletteItems, stepPaletteItem } from "~/lib/pattern/";
import { StitchGraphics } from "~/lib/pixi/";
import type { FloatingPreview } from "~/lib/pixi/";
import { getMouseButtons } from "~/lib/pixi/utils/";
import { shiftMask } from "~/lib/selection/";
import { BucketTool, EyedropperTool, MoveTool, SelectionTool, StitchTool, tools } from "~/lib/tools/";
import type { PatternEditorTool, PatternEditorToolContext } from "~/lib/tools/";
import { ARROW_CURSOR, loadToolCursor } from "~/lib/tools/cursors.ts";
import type { ToolEventDetail, TransformEventDetail } from "~/lib/types/";
import { LoggerService } from "~/services/";
import {
  PaletteMode,
  useColorCorrectionStore,
  useEditorStateStore,
  usePatternStore,
  useSelectionStore,
} from "~/stores/";
import { addSymbolFonts } from "~/utils/font-face.ts";

export interface PatternWorkspaceProps extends Omit<PatternCanvasProps, "pattern"> {
  /** The pattern shown in this workspace. */
  pattern: Pattern;
  /**
   * Whether this workspace shows the active pattern (the one edited by the tools, palette and panels).
   * An inactive workspace only displays its pattern: a click activates it,
   * while the eyedropper picks a color from it into the active pattern's palette.
   */
  active?: boolean;
}

defineOptions({ inheritAttrs: false });

const { pattern, active = true, ...canvasProps } = defineProps<PatternWorkspaceProps>();

const emit = defineEmits<{ activate: [] }>();

const { files } = useEditor();
const { ensurePaletteItem } = usePaletteTransfer();
const filePicker = useFilePicker();
const { fluent } = useI18n();
const toast = useToast();

const editorStateStore = useEditorStateStore();
const patternStore = usePatternStore();
const selectionStore = useSelectionStore();
const colorCorrectionStore = useColorCorrectionStore();

const { stepQuickTool } = useToolbarItems();
const toolItemGroups = useToolItems();
const toolItems = computed(() => Object.values(toolItemGroups).flatMap((group) => group.value));

const patternCanvas = useTemplateRef<InstanceType<typeof PatternCanvas>>("patternCanvas");

const canvasContextMenuOptions = computed<ContextMenuItem[][]>(() => {
  const {
    fullstitches,
    petitestitches,
    halfstitches,
    quarterstitches,
    linestitches,
    nodestitches,
    eraser,
    cursor,
    eyedropper,
    bucket,
  } = toolItemGroups;

  function toContextMenuItem(item: ToolSelectItem): ContextMenuItem {
    return {
      icon: item.icon,
      label: item.label,
      shortcut: item.shortcut,
      onSelect: () => (editorStateStore.selectedTool = item.value as PatternEditorTool),
    };
  }

  return [
    [
      {
        label: fluent.$t("canvas-ctx-menu-tools"),
        children: [
          toContextMenuItem(fullstitches.value[0]!),
          {
            icon: "stitch-petite",
            label: fluent.$t("stitch-petite"),
            children: petitestitches.value.map(toContextMenuItem),
          },
          {
            icon: "stitch-half",
            label: fluent.$t("stitch-half"),
            children: halfstitches.value.map(toContextMenuItem),
          },
          {
            icon: "stitch-quarter",
            label: fluent.$t("stitch-quarter"),
            children: quarterstitches.value.map(toContextMenuItem),
          },
          {
            icon: "stitch-back",
            label: fluent.$t("stitch-line"),
            children: linestitches.value.map(toContextMenuItem),
          },
          {
            icon: "stitch-french-knot",
            label: fluent.$t("stitch-node"),
            children: nodestitches.value.map(toContextMenuItem),
          },
          { type: "separator" },
          toContextMenuItem(eraser.value[0]!),
          toContextMenuItem(cursor.value[0]!),
          toContextMenuItem(eyedropper.value[0]!),
          toContextMenuItem(bucket.value[0]!),
        ],
      },
      {
        label: fluent.$t("canvas-ctx-menu-image"),
        children: [
          {
            icon: "image",
            label: fluent.$t("canvas-ctx-menu-image-set"),
            async onSelect() {
              const handle = await filePicker.open({
                types: filePicker.filters.image,
                id: filePicker.ids.image,
              });
              if (handle) await patternStore.setReferenceImage(await handle.getFile());
            },
          },
          {
            icon: "image-off",
            label: fluent.$t("canvas-ctx-menu-image-remove"),
            color: "error",
            disabled: !patternStore.pattern.referenceImage,
            onSelect: () => patternStore.removeReferenceImage(),
          },
        ],
      },
    ],
    [
      {
        icon: "crop",
        label: fluent.$t("canvas-ctx-menu-crop-to-design"),
        async onSelect() {
          // Stitch coordinates change, so the selection would point to other cells.
          await selectionStore.placeFloating();
          await selectionStore.clear();
          const cropped = await patternStore.cropFabricToStitches();
          if (cropped) patternCanvas.value?.setCanvasZoom("fit");
          else toast.add({ title: fluent.$t("canvas-ctx-menu-crop-to-design-nothing") });
        },
      },
      {
        icon: "rulers",
        label: fluent.$t("canvas-ctx-menu-remove-guides"),
        disabled: patternStore.pattern.guides.isEmpty,
        onSelect: () => patternStore.updateGuides(new Guides()),
      },
    ],
  ];
});

watch(
  () => pattern,
  async (pattern, oldPattern) => {
    if (pattern.isNil || pattern.id === oldPattern?.id) return;
    await loadSymbolFonts(pattern.palette.usedSymbolFonts);
  },
  { immediate: true },
);

watch(
  () => editorStateStore.selectedTool,
  () => {
    if (!active || pattern.isNil) return;
    patternCanvas.value?.blurReferenceImage();
  },
  { immediate: true },
);

/** The last known zoom of this canvas, so it can be shown in the footer when this workspace becomes active. */
let currentScale: number | undefined;

let ignoreNextWatch = false;
watch(
  () => editorStateStore.canvasZoom,
  (zoom) => {
    if (ignoreNextWatch) {
      ignoreNextWatch = false;
      return;
    }
    // The zoom of another workspace or the one synced from this canvas on activation.
    if (!active || (typeof zoom === "number" && currentScale !== undefined && zoom === Math.round(currentScale))) {
      return;
    }

    patternCanvas.value?.setCanvasZoom(zoom);
  },
);

// When this workspace becomes active, show its own zoom instead of resetting it.
watch(
  () => active,
  (active) => {
    if (active && currentScale !== undefined) editorStateStore.canvasZoom = Math.round(currentScale);
  },
);

/**
 * Whether the current pointer gesture is picking a palette item (the eyedropper).
 * It is decided once, when the pointer is pressed (`Shift` is held or the eyedropper tool is selected),
 * so pressing or releasing `Shift` in the middle of a gesture doesn't leave the selected tool with an unfinished transaction.
 */
let isPickingPaletteItem = false;

/** Whether the current pointer gesture picks a color for the color correction. */
let isPickingCorrectionTarget = false;

/** Whether the current pointer gesture erases stitches with the right mouse button. */
let isErasingWithRightButton = false;
/** Whether the current press edits a hidden layer, so it's ignored until the release. */
let isEditBlocked = false;
/** Whether the current stroke has already drawn or erased something, or told why it can't. */
let isStrokeExplained = false;

/** Whether a stroke may draw or erase there. If it starts outside the selection, explains it once. */
function allowsEditing(target: Parameters<typeof selectionStore.allowsEditing>[0]) {
  const allowed = selectionStore.allowsEditing(target);
  if (!allowed && !isStrokeExplained) selectionStore.notifyOutsideSelection();
  isStrokeExplained = true;
  return allowed;
}

/** Whether a press with the tool changes the stitches of the active layer. Selection tools check the layer themselves. */
function isEditingTool(tool: PatternEditorTool) {
  return tool instanceof StitchTool || tool instanceof BucketTool || tool === tools.Eraser;
}

const isShiftPressed = useKeyModifier("Shift", { initial: false });
/** Whether the selected tool paints cells. Such tools have the arrow cursor without an icon, so it doesn't cover the cells. */
function isPaintingTool() {
  const tool = editorStateStore.selectedTool;
  return tool instanceof StitchTool || tool instanceof BucketTool;
}

/** The icon of the tool which will be used by a press on the canvas. Painting tools have none. */
const cursorIcon = computed(() => {
  const tool = editorStateStore.selectedTool;
  if (colorCorrectionStore.picking) return "eyedropper";
  if ((isShiftPressed.value && !isSelectionTool()) || tool === tools.Eyedropper) return "eyedropper";
  // An inactive workspace is only activated by a press. The cursor tool has the regular arrow,
  // and the reference image sets its own cursors while it's being transformed.
  if (!active || tool === tools.Cursor || isPaintingTool()) return undefined;
  return toolItems.value.find((item) => item.value === tool)?.icon;
});

/** The CSS cursor of the selected tool. */
const toolCursor = computedAsync(
  async () => {
    const icon = cursorIcon.value;
    if (icon) return await loadToolCursor(icon);
    return active && isPaintingTool() ? ARROW_CURSOR : undefined;
  },
  undefined,
  { onError: (error) => LoggerService.error(`Failed to load the tool cursor: ${error}`) },
);

/** Whether a selection tool is selected (with it, `Shift` adds to the selection instead of picking a color). */
function isSelectionTool() {
  const tool = editorStateStore.selectedTool;
  return tool instanceof SelectionTool || tool instanceof MoveTool;
}

/**
 * The move tool only drags the selection: a press outside it (or with `Shift`/`Alt`) makes a new selection
 * with the selection tool used last, which switches back to the move tool once something is selected.
 */
function delegateMoveToolPress(detail: ToolEventDetail) {
  if (detail.event.type !== "pointerdown" || !(editorStateStore.selectedTool instanceof MoveTool)) return;
  const mask = selectionStore.get(patternStore.pattern);
  const inside = mask?.has(Math.floor(detail.end.x), Math.floor(detail.end.y)) ?? false;
  if (inside && !detail.modifiers.mod2 && !detail.modifiers.mod3) return;
  editorStateStore.selectedTool = selectionStore.lastSelectionTool;
}

/** Takes the color of the stitch under the pointer for the color correction, if any. */
function pickCorrectionTarget({ event, end }: ToolEventDetail) {
  const stitch = event.target instanceof StitchGraphics ? event.target.stitch : pattern.findStitchAt(end.x, end.y);
  const item = stitch && pattern.palette.get(stitch.palindex);
  if (item) colorCorrectionStore.pick(item);
}

/** Selects the palette item of the stitch under the pointer, if any. */
function pickPaletteItem({ event, end }: ToolEventDetail) {
  const stitch = event.target instanceof StitchGraphics ? event.target.stitch : pattern.findStitchAt(end.x, end.y);
  if (stitch === undefined) return;

  editorStateStore.selectedPaletteItemIndex = stitch.palindex;
  selectPaintingTool();
}

/**
 * Keeps the selected stitch or bucket tool, so the user can continue with the picked color.
 * Otherwise (the eraser, cursor or eyedropper), switches to the full stitch tool.
 */
function selectPaintingTool() {
  if (!isPaintingTool()) editorStateStore.selectedTool = tools.FullStitch;
}

/**
 * Picks the color of the stitch under the pointer in this (inactive) pattern into the active pattern's palette.
 * The color is matched by brand and number; if the active palette has no such color, it is added there.
 */
async function pickPaletteItemIntoActivePattern({ event, end }: ToolEventDetail) {
  const target = patternStore.pattern;
  if (target.isNil) return;

  const stitch = event.target instanceof StitchGraphics ? event.target.stitch : pattern.findStitchAt(end.x, end.y);
  const source = stitch === undefined ? undefined : pattern.palette.get(stitch.palindex);
  if (source === undefined) return;

  const palindex = await ensurePaletteItem(source);
  if (palindex === undefined) return;

  editorStateStore.selectedPaletteItemIndex = palindex;
  selectPaintingTool();
}

async function handleToolMainAction(detail: ToolEventDetail) {
  if (detail.event.type === "pointerdown") isStrokeExplained = false;
  // The color can be taken from any open pattern.
  if (detail.event.type === "pointerdown") isPickingCorrectionTarget = colorCorrectionStore.picking;
  if (isPickingCorrectionTarget) {
    if (detail.event.type === "pointerdown") pickCorrectionTarget(detail);
    return;
  }
  if (!active) {
    if (detail.event.type !== "pointerdown") return;
    if (detail.modifiers.mod2 || editorStateStore.selectedTool instanceof EyedropperTool) {
      if (editorStateStore.paletteMode !== PaletteMode.Editing) await pickPaletteItemIntoActivePattern(detail);
    } else emit("activate");
    return;
  }
  if (patternStore.pattern.isNil || editorStateStore.paletteMode === PaletteMode.Editing) return;
  if (detail.event.type === "pointerdown") {
    isPickingPaletteItem =
      (detail.modifiers.mod2 && !isSelectionTool()) || editorStateStore.selectedTool === tools.Eyedropper;
  }
  if (isPickingPaletteItem) return pickPaletteItem(detail);
  if (detail.event.type === "pointerdown") {
    isEditBlocked = isEditingTool(editorStateStore.selectedTool) && !selectionStore.ensureLayerVisible();
  }
  if (isEditBlocked) return;
  delegateMoveToolPress(detail);
  await editorStateStore.selectedTool.main(createPatternEditorToolContext(detail));
}

async function handleToolAntiAction(detail: ToolEventDetail) {
  if (detail.event.type === "pointerdown") isStrokeExplained = false;
  if (!active) {
    if (detail.event.type === "pointerdown") emit("activate");
    return;
  }
  if (patternStore.pattern.isNil || editorStateStore.paletteMode === PaletteMode.Editing) return;
  if (detail.event.type === "pointerdown" && getMouseButtons(detail.event).right) {
    // The right button erases stitches with any selected tool.
    isErasingWithRightButton = true;
    isPickingPaletteItem = false;
    isEditBlocked = !selectionStore.ensureLayerVisible();
  }
  if (isEditBlocked) return;
  if (isErasingWithRightButton) return tools.Eraser.main(createPatternEditorToolContext(detail));
  if (isPickingPaletteItem) return;
  delegateMoveToolPress(detail);
  await editorStateStore.selectedTool.anti?.(createPatternEditorToolContext(detail));
}

async function handleToolRelease(detail: ToolEventDetail) {
  if (isPickingCorrectionTarget) {
    isPickingCorrectionTarget = false;
    return;
  }
  if (!active) return;
  if (patternStore.pattern.isNil || editorStateStore.paletteMode === PaletteMode.Editing) return;
  if (isEditBlocked) {
    isEditBlocked = false;
    isErasingWithRightButton = false;
    return;
  }
  if (isErasingWithRightButton) {
    // Close the eraser's transaction even if released outside, so the whole stroke is undone in one step.
    isErasingWithRightButton = false;
    return tools.Eraser.release(createPatternEditorToolContext(detail));
  }
  if (isPickingPaletteItem) {
    isPickingPaletteItem = false;
    return;
  }
  const tool = editorStateStore.selectedTool;
  // The cursor tool only reacts to releases on the canvas.
  // Other tools must always be released to close their history transaction, even if the pointer left the canvas.
  if (detail.event.type === "pointerupoutside" && tool === tools.Cursor) return;
  await tool.release?.(createPatternEditorToolContext(detail));
}

function handleTransform(detail: TransformEventDetail) {
  currentScale = detail.scale;
  if (!active) return;

  const scale = Math.round(detail.scale);
  if (editorStateStore.canvasZoom !== scale) {
    ignoreNextWatch = true;
    editorStateStore.canvasZoom = scale;
  }
}

/** Selects the next or the previous color, in the order they are shown in the palette panel. */
function handleWheelStep(step: 1 | -1) {
  const { palette } = pattern;
  const index = editorStateStore.selectedPaletteItemIndex;
  const item = stepPaletteItem(
    orderPaletteItems(palette.itemsInVisualOrder, editorStateStore.paletteOrder),
    index === undefined ? undefined : palette.get(index),
    step,
  );
  if (item) editorStateStore.selectedPaletteItemIndex = palette.items.indexOf(item);
}

/** The offset of the selection being dragged with the move tool. */
const dragOffset = shallowRef<{ dx: number; dy: number }>();

/** The selection outline, following the drag. */
const canvasSelection = computed(() => {
  const mask = selectionStore.get(pattern);
  const offset = active ? dragOffset.value : undefined;
  return mask && offset ? shiftMask(mask, offset.dx, offset.dy) : mask;
});

/**
 * The fragment floating over the pattern, following the drag.
 * While the selection is dragged for the first time (it's not lifted yet), its crosses are shown moved,
 * with fabric-colored holes where they are.
 */
const canvasFloating = computed<FloatingPreview | undefined>(() => {
  const offset = (active ? dragOffset.value : undefined) ?? { dx: 0, dy: 0 };
  const f = selectionStore.floatingOf(pattern);
  if (f) {
    const { x, y } = f.fragment.origin;
    return {
      fabricColor: pattern.fabric.color.toNumber(),
      holes: [],
      cells: f.fragment.stitches.map((s) => ({
        x: x + s.x + offset.dx,
        y: y + s.y + offset.dy,
        color: f.palette.get(s.palindex)?.color.toNumber() ?? 0,
      })),
    };
  }

  const mask = selectionStore.get(pattern);
  if (!mask || !dragOffset.value || !active) return undefined;
  const layer = pattern.layers.get(editorStateStore.selectedLayerIndex);
  const stitches = layer?.fullstitches.filter((s) => s.kind === FullStitchKind.Full && mask.has(s.x, s.y)) ?? [];
  return {
    fabricColor: pattern.fabric.color.toNumber(),
    holes: stitches.map(({ x, y }) => ({ x, y })),
    cells: stitches.map(({ x, y, palindex }) => ({
      x: x + offset.dx,
      y: y + offset.dy,
      color: pattern.palette.get(palindex)?.color.toNumber() ?? 0,
    })),
  };
});

function createPatternEditorToolContext(detail: ToolEventDetail): PatternEditorToolContext {
  return {
    ...detail,
    pattern: patternStore.pattern,
    layerIndex: editorStateStore.selectedLayerIndex,
    api: {
      async addStitch(stitch) {
        const palindex = editorStateStore.selectedPaletteItemIndex;
        if (palindex !== undefined && allowsEditing(stitch)) {
          stitch.palindex = palindex;
          await patternStore.addStitch(editorStateStore.selectedLayerIndex, stitch);
        }
      },
      async removeStitch(stitch) {
        if (allowsEditing(stitch)) await patternStore.removeStitch(editorStateStore.selectedLayerIndex, stitch);
      },
      async removeStitchAt(x, y) {
        if (allowsEditing({ x, y })) await patternStore.removeStitchAt(editorStateStore.selectedLayerIndex, x, y);
      },
      recolorAt: selectionStore.recolorAt,

      async updateReferenceImageSettings(settings) {
        await patternStore.updateReferenceImageSettings(settings);
      },

      startTransaction: patternStore.startTransaction,
      endTransaction: patternStore.endTransaction,
    },
    ui: {
      referenceImage: {
        getSettings: () => patternCanvas.value?.getReferenceImageSettings(),
        focus: () => patternCanvas.value?.focusReferenceImage(),
        blur: () => patternCanvas.value?.blurReferenceImage(),
      },

      selection: {
        get: () => selectionStore.get(patternStore.pattern),
        set: (mask, options) => selectionStore.setActive(mask, options),
        wand: colorCorrectionStore.wand,
        preview: (points, closed) => patternCanvas.value?.setSelectionPreview(points, closed),
        previewMove: (offset) => (dragOffset.value = offset),
        selected: (tool) => selectionStore.selectionMade(tool),
        move: (dx, dy) => selectionStore.move(dx, dy),
      },

      hint: {
        drawLine(stitch) {
          const palindex = editorStateStore.selectedPaletteItemIndex;
          if (palindex !== undefined) {
            stitch.palindex = palindex;
            patternCanvas.value?.drawLineHint(stitch);
          }
        },
        drawNode(stitch) {
          const palindex = editorStateStore.selectedPaletteItemIndex;
          if (palindex !== undefined) {
            stitch.palindex = palindex;
            patternCanvas.value?.drawNodeHint(stitch);
          }
        },
        clear() {
          patternCanvas.value?.clearHint();
        },
      },
    },
  };
}

async function loadSymbolFonts(fonts: string[]) {
  const results = await Promise.allSettled(
    fonts.map(async (font) => {
      // @ts-expect-error The `FontFace` constructor do accept `TypedArray`s.
      const fontFace = new FontFace(font, await files.loadFontContent(font));
      return fontFace.load();
    }),
  );
  const failedFonts: string[] = [];
  const fontFaces = results
    .map((result, index) => {
      if (result.status === "fulfilled") return result.value;
      const fontName = fonts[index]!;
      failedFonts.push(fontName);
      LoggerService.error(`Failed to load symbol font "${fontName}": ${result.reason}`);
      return undefined;
    })
    .filter((fontFace) => fontFace !== undefined);
  addSymbolFonts(fontFaces);

  if (failedFonts.length) {
    const failedFontsMessage = fluent.$ta("canvas-symbol-fonts-load-failure", { fonts: failedFonts.join(", ") });
    const { title, description } = failedFontsMessage as { title: string; description: string };
    toast.add({ title, description, color: "error" });
  }
}
</script>

<template>
  <ContextMenu :items="canvasContextMenuOptions" :disabled="!active">
    <PatternCanvas
      ref="patternCanvas"
      v-bind="{ ...$attrs, ...canvasProps }"
      :pattern="pattern"
      :highlighted-palette-item="
        active && editorStateStore.highlightSelectedColor ? editorStateStore.selectedPaletteItemIndex : undefined
      "
      :show-gaps="editorStateStore.showGaps"
      :selection="canvasSelection"
      :selection-outline-only="active && colorCorrectionStore.open"
      :floating="canvasFloating"
      :color-preview="active ? colorCorrectionStore.preview : undefined"
      :editable="active && editorStateStore.paletteMode !== PaletteMode.Editing"
      :class="[$style.canvas, toolCursor && $style.toolCursor]"
      :style="{ '--tool-cursor': toolCursor }"
      @tool-main-action="handleToolMainAction"
      @tool-anti-action="handleToolAntiAction"
      @tool-release="handleToolRelease"
      @transform="handleTransform"
      @wheel-step="handleWheelStep"
      @tool-step="stepQuickTool"
      @update-guides="patternStore.updateGuides"
    />
  </ContextMenu>
</template>

<style module>
.tool-cursor {
  cursor: var(--tool-cursor) !important;
}

/* The mouse is over a ruler, where guides are placed and dragged. The viewport sets `data-ruler`. */
.canvas[data-ruler="vertical"] {
  cursor: col-resize !important;
}

.canvas[data-ruler="horizontal"] {
  cursor: row-resize !important;
}

/* Panning the canvas: `Space` is held (ready) or the canvas is being dragged (active). The viewport sets `data-pan`. */
.canvas[data-pan="ready"] {
  cursor: grab !important;
}

.canvas[data-pan="active"] {
  cursor: grabbing !important;
}
</style>
