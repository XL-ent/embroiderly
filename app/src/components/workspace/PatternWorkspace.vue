<script lang="ts" setup>
import { ContextMenu, useToast } from "@embroiderly/ui";
import type { ContextMenuItem, ToolSelectItem } from "@embroiderly/ui";

import { useKeyModifier } from "@vueuse/core";
import { computed, useTemplateRef, watch } from "vue";

import { PatternCanvas } from "~/components/canvas/";
import type { PatternCanvasProps } from "~/components/canvas/";
import { useEditor, useFilePicker, useI18n, useToolItems } from "~/composables/";
import { StitchGraphics } from "~/lib/pixi/";
import { getMouseButtons } from "~/lib/pixi/utils/";
import { StitchTool, tools } from "~/lib/tools/";
import type { PatternEditorTool, PatternEditorToolContext } from "~/lib/tools/";
import type { ToolEventDetail, TransformEventDetail } from "~/lib/types/";
import { LoggerService } from "~/services/";
import { PaletteMode, useEditorStateStore, usePatternStore, usePatternFileStore } from "~/stores/";
import { addSymbolFonts } from "~/utils/font-face.ts";

defineOptions({ inheritAttrs: false });

const props = defineProps<Omit<PatternCanvasProps, "pattern">>();

const { events, files } = useEditor();
const filePicker = useFilePicker();
const { fluent } = useI18n();
const toast = useToast();

const editorStateStore = useEditorStateStore();
const patternStore = usePatternStore();
const patternFileStore = usePatternFileStore();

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
  } = useToolItems();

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
  ];
});

events.on("pattern-info:update", (patternInfo) => {
  patternFileStore.updateOpenedPattern(patternStore.pattern.id, patternInfo.title);
});

watch(
  () => patternStore.pattern,
  async (pattern, oldPattern) => {
    if (pattern.isNil || pattern.id === oldPattern?.id) return;
    await loadSymbolFonts(pattern.palette.usedSymbolFonts);
  },
  { immediate: true },
);

watch(
  () => editorStateStore.selectedTool,
  () => {
    if (patternStore.pattern.isNil) return;
    patternCanvas.value?.blurReferenceImage();
  },
  { immediate: true },
);

let ignoreNextWatch = false;
watch(
  () => editorStateStore.canvasZoom,
  (zoom) => {
    if (ignoreNextWatch) {
      ignoreNextWatch = false;
      return;
    }

    patternCanvas.value?.setCanvasZoom(zoom);
  },
);

/**
 * Whether the current pointer gesture is picking a palette item (the eyedropper).
 * It is decided once, when the pointer is pressed (`Shift` is held or the eyedropper tool is selected),
 * so pressing or releasing `Shift` in the middle of a gesture doesn't leave the selected tool with an unfinished transaction.
 */
let isPickingPaletteItem = false;

/** Whether the current pointer gesture erases stitches with the right mouse button. */
let isErasingWithRightButton = false;

const isShiftPressed = useKeyModifier("Shift", { initial: false });
/** Whether to show the eyedropper cursor over the canvas. */
const isEyedropperCursor = computed(() => isShiftPressed.value || editorStateStore.selectedTool === tools.Eyedropper);

/** Selects the palette item of the stitch under the pointer, if any. */
function pickPaletteItem({ event, end }: ToolEventDetail) {
  const stitch =
    event.target instanceof StitchGraphics ? event.target.stitch : patternStore.pattern.findStitchAt(end.x, end.y);
  if (stitch === undefined) return;

  editorStateStore.selectedPaletteItemIndex = stitch.palindex;
  // Keep the selected stitch tool, so the user can continue drawing with the picked color.
  // Otherwise (the eraser, cursor or eyedropper), switch to the full stitch tool.
  if (!(editorStateStore.selectedTool instanceof StitchTool)) editorStateStore.selectedTool = tools.FullStitch;
}

async function handleToolMainAction(detail: ToolEventDetail) {
  if (patternStore.pattern.isNil || editorStateStore.paletteMode === PaletteMode.Editing) return;
  if (detail.event.type === "pointerdown") {
    isPickingPaletteItem = detail.modifiers.mod2 || editorStateStore.selectedTool === tools.Eyedropper;
  }
  if (isPickingPaletteItem) return pickPaletteItem(detail);
  await editorStateStore.selectedTool.main(createPatternEditorToolContext(detail));
}

async function handleToolAntiAction(detail: ToolEventDetail) {
  if (patternStore.pattern.isNil || editorStateStore.paletteMode === PaletteMode.Editing) return;
  if (detail.event.type === "pointerdown" && getMouseButtons(detail.event).right) {
    // The right button erases stitches with any selected tool.
    isErasingWithRightButton = true;
    isPickingPaletteItem = false;
  }
  if (isErasingWithRightButton) return tools.Eraser.main(createPatternEditorToolContext(detail));
  if (isPickingPaletteItem) return;
  await editorStateStore.selectedTool.anti?.(createPatternEditorToolContext(detail));
}

async function handleToolRelease(detail: ToolEventDetail) {
  if (patternStore.pattern.isNil || editorStateStore.paletteMode === PaletteMode.Editing) return;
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
  const scale = Math.round(detail.scale);
  if (editorStateStore.canvasZoom !== scale) {
    ignoreNextWatch = true;
    editorStateStore.canvasZoom = scale;
  }
}

function createPatternEditorToolContext(detail: ToolEventDetail): PatternEditorToolContext {
  return {
    ...detail,
    pattern: patternStore.pattern,
    api: {
      async addStitch(stitch) {
        const palindex = editorStateStore.selectedPaletteItemIndex;
        if (palindex !== undefined) {
          stitch.palindex = palindex;
          await patternStore.addStitch(editorStateStore.selectedLayerIndex, stitch);
        }
      },
      async removeStitch(stitch) {
        await patternStore.removeStitch(editorStateStore.selectedLayerIndex, stitch);
      },
      async removeStitchAt(x, y) {
        await patternStore.removeStitchAt(editorStateStore.selectedLayerIndex, x, y);
      },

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
  <ContextMenu :items="canvasContextMenuOptions">
    <PatternCanvas
      ref="patternCanvas"
      v-bind="{ ...$attrs, ...props }"
      :pattern="patternStore.pattern"
      :highlighted-palette-item="
        editorStateStore.highlightSelectedColor ? editorStateStore.selectedPaletteItemIndex : undefined
      "
      :show-gaps="editorStateStore.showGaps"
      :class="[$style.canvas, { [$style.eyedropper]: isEyedropperCursor }]"
      @tool-main-action="handleToolMainAction"
      @tool-anti-action="handleToolAntiAction"
      @tool-release="handleToolRelease"
      @transform="handleTransform"
    />
  </ContextMenu>
</template>

<style module>
/* The eyedropper icon from the icons sprite, with a white outline to be visible on dark stitches. */
.eyedropper {
  cursor:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath fill='black' stroke='white' stroke-width='1' paint-order='stroke' d='M19.35 11.72L17.22 13.85L15.81 12.43L8.1 20.14L3.5 22L2 20.5L3.86 15.9L11.57 8.19L10.15 6.78L12.28 4.65zM16.76 3c1.17-1.17 3.07-1.17 4.24 0s1.17 3.07 0 4.24l-1.92 1.92l-4.24-4.24z'/%3E%3C/svg%3E")
      2 22,
    crosshair !important;
}

/* Panning the canvas: `Space` is held (ready) or the canvas is being dragged (active). The viewport sets `data-pan`. */
.canvas[data-pan="ready"] {
  cursor: grab !important;
}
.canvas[data-pan="active"] {
  cursor: grabbing !important;
}
</style>
