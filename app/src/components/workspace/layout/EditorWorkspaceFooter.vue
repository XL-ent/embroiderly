<script lang="ts" setup>
import { ButtonIcon, Icon } from "@embroiderly/ui";

import { computed } from "vue";

import { CanvasZoomControls } from "~/components/canvas/";
import { PaletteMode, useEditorStateStore, usePatternStore } from "~/stores/";

const { disabled = false } = defineProps<{
  disabled?: boolean;
}>();

const editorStateStore = useEditorStateStore();
const patternStore = usePatternStore();

/** The layer being edited. */
const activeLayer = computed(() => {
  const { pattern } = patternStore;
  const layer = pattern.isNil ? undefined : pattern.layers.get(editorStateStore.selectedLayerIndex);
  return layer && { index: layer.index, name: layer.name, visible: layer.visible };
});
</script>

<template>
  <div tabindex="-1" :class="$style.footer">
    <ButtonIcon
      color="neutral"
      variant="ghost"
      shortcut="Ctrl+Shift+L"
      :icon="editorStateStore.palettePanelCollapsed ? 'panel-left-open' : 'panel-left-close'"
      :tooltip="editorStateStore.palettePanelCollapsed ? $t('palette-panel-expand') : $t('palette-panel-collapse')"
      :disabled="disabled || editorStateStore.paletteMode === PaletteMode.Editing"
      @click="
        () => {
          editorStateStore.palettePanelCollapsed = !editorStateStore.palettePanelCollapsed;
        }
      "
    />

    <div
      v-if="activeLayer"
      data-testid="active-layer"
      :title="$t('canvas-layers-active')"
      :class="[$style.layer, { [$style.hidden]: !activeLayer.visible }]"
    >
      <Icon :name="activeLayer.visible ? 'layers' : 'visibility-off'" :class="$style['layer-icon']" />
      <span :class="$style['layer-name']">
        {{ activeLayer.name || $t("canvas-layers-placeholder", { index: activeLayer.index + 1 }) }}
      </span>
    </div>

    <CanvasZoomControls
      v-model="editorStateStore.canvasZoom"
      :min="1"
      :max="100"
      :disabled="disabled"
      :class="$style.zoom"
    />

    <ButtonIcon
      color="neutral"
      variant="ghost"
      shortcut="Ctrl+Shift+R"
      :icon="editorStateStore.canvasPanelCollapsed ? 'panel-right-open' : 'panel-right-close'"
      :tooltip="editorStateStore.canvasPanelCollapsed ? $t('canvas-panel-expand') : $t('canvas-panel-collapse')"
      :disabled="disabled"
      @click="
        () => {
          editorStateStore.canvasPanelCollapsed = !editorStateStore.canvasPanelCollapsed;
        }
      "
    />
  </div>
</template>

<style module>
.footer {
  display: flex;
  gap: calc(var(--spacing) * 2);
  align-items: center;

  padding-block: calc(var(--spacing) * 1);
  padding-inline: calc(var(--spacing) * 2);
  border-top: 1px solid var(--border-color-default);
}

.layer {
  display: flex;
  gap: calc(var(--spacing) * 1.5);
  align-items: center;

  min-width: 0;

  font-size: var(--text-sm);
}

.hidden {
  color: var(--text-color-dimmed);
}

.layer-icon {
  flex-shrink: 0;

  width: calc(var(--spacing) * 4);
  height: calc(var(--spacing) * 4);
}

.layer-name {
  overflow: hidden;

  text-overflow: ellipsis;
  white-space: nowrap;
}

.zoom {
  width: 100%;
  max-width: var(--container-3xs);
  margin-left: auto;
}
</style>
