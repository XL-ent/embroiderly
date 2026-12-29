<script setup lang="ts">
import { Button, ButtonIcon, ContextMenu, Editable, Icon, Tree } from "@embroiderly/ui";
import type { ContextMenuItem, TreeItem } from "@embroiderly/ui";

import { insertNodeAt, removeNode, useSortable } from "@vueuse/integrations/useSortable";
import { computed, nextTick, shallowRef, watch, watchEffect, useTemplateRef } from "vue";

import { useI18n } from "~/composables/";
import type { LayerVisibility } from "~/lib/pattern/";
import type { Layer } from "~/lib/pattern/";

interface LayerTreeItem extends TreeItem {
  index: number;
  visible: boolean;
  toggledVisibility: LayerVisibility;
  placeholder?: string;
}

export interface CanvasLayersProps {
  layers: Layer[];
  disabled?: boolean;
}

export interface CanvasLayersEmits {
  addLayer: [];
  removeLayer: [index: number];
  /** Merge the layer into the one below it. */
  mergeLayerDown: [index: number];
  mergeVisibleLayers: [];
  renameLayer: [layerIndex: number, name: string];
  toggleLayerVisibility: [layerIndex: number, visibility: LayerVisibility];
  moveLayer: [oldPosition: number, newPosition: number];
}

const modelValue = defineModel<number>({ required: true });
const props = defineProps<CanvasLayersProps>();
const emits = defineEmits<CanvasLayersEmits>();

const { fluent } = useI18n();

const layerItems = computed<LayerTreeItem[]>(() =>
  props.layers.map((layer) => {
    const visibility = layer.getVisibility();

    return {
      index: layer.index,
      label: layer.name,
      placeholder: fluent.$t("canvas-layers-placeholder", { index: layer.index + 1 }),
      value: `layer-${layer.index}`,
      visible: visibility.visible,
      toggledVisibility: { ...visibility, visible: !visibility.visible },
      defaultExpanded: layer.index === 0,
      onSelect() {
        modelValue.value = layer.index;
      },
      children: [
        {
          index: layer.index,
          label: fluent.$t("canvas-layers-full-stitches"),
          value: `layer-${layer.index}-fullstitches`,
          icon: "stitch-full",
          visible: visibility.fullstitchesVisible,
          toggledVisibility: { ...visibility, fullstitchesVisible: !visibility.fullstitchesVisible },
          disabled: !visibility.visible,
        },
        {
          index: layer.index,
          label: fluent.$t("canvas-layers-petite-stitches"),
          value: `layer-${layer.index}-petitestitches`,
          icon: "stitch-petite",
          visible: visibility.petitestitchesVisible,
          toggledVisibility: { ...visibility, petitestitchesVisible: !visibility.petitestitchesVisible },
          disabled: !visibility.visible,
        },
        {
          index: layer.index,
          label: fluent.$t("canvas-layers-half-stitches"),
          value: `layer-${layer.index}-halfstitches`,
          icon: "stitch-half",
          visible: visibility.halfstitchesVisible,
          toggledVisibility: { ...visibility, halfstitchesVisible: !visibility.halfstitchesVisible },
          disabled: !visibility.visible,
        },
        {
          index: layer.index,
          label: fluent.$t("canvas-layers-quarter-stitches"),
          value: `layer-${layer.index}-quarterstitches`,
          icon: "stitch-quarter",
          visible: visibility.quarterstitchesVisible,
          toggledVisibility: { ...visibility, quarterstitchesVisible: !visibility.quarterstitchesVisible },
          disabled: !visibility.visible,
        },
        {
          index: layer.index,
          label: fluent.$t("canvas-layers-back-stitches"),
          value: `layer-${layer.index}-backstitches`,
          icon: "stitch-back",
          visible: visibility.backstitchesVisible,
          toggledVisibility: { ...visibility, backstitchesVisible: !visibility.backstitchesVisible },
          disabled: !visibility.visible,
        },
        {
          index: layer.index,
          label: fluent.$t("canvas-layers-straight-stitches"),
          value: `layer-${layer.index}-straightstitches`,
          icon: "stitch-straight",
          visible: visibility.straightstitchesVisible,
          toggledVisibility: { ...visibility, straightstitchesVisible: !visibility.straightstitchesVisible },
          disabled: !visibility.visible,
        },
        {
          index: layer.index,
          label: fluent.$t("canvas-layers-french-knots"),
          value: `layer-${layer.index}-frenchknots`,
          icon: "stitch-french-knot",
          visible: visibility.frenchknotsVisible,
          toggledVisibility: { ...visibility, frenchknotsVisible: !visibility.frenchknotsVisible },
          disabled: !visibility.visible,
        },
        {
          index: layer.index,
          label: fluent.$t("canvas-layers-beads"),
          value: `layer-${layer.index}-beads`,
          icon: "stitch-bead",
          visible: visibility.beadsVisible,
          toggledVisibility: { ...visibility, beadsVisible: !visibility.beadsVisible },
          disabled: !visibility.visible,
        },
      ],
    };
  }),
);
const selectedLayerItem = computed(() => layerItems.value.find((item) => item.index === modelValue.value));
const selectedLayerDisplayName = computed(
  () => selectedLayerItem.value?.label || (selectedLayerItem.value?.placeholder ?? ""),
);

/** The highlighted item: the selected layer or one of its stitch types. */
const highlightedItem = shallowRef(selectedLayerItem.value);
// The selected layer also changes without a click here, e.g. when adding a layer is undone.
watch(selectedLayerItem, (item) => {
  if (highlightedItem.value?.index !== item?.index) highlightedItem.value = item;
});

// Layers are given in the visual order, from top to bottom.
const canMergeDown = computed(() => {
  const position = props.layers.findIndex((layer) => layer.index === modelValue.value);
  return position !== -1 && position < props.layers.length - 1;
});
const canMergeVisible = computed(() => props.layers.filter((layer) => layer.visible).length > 1);

const contextMenuItems = computed<ContextMenuItem[]>(() => [
  {
    label: fluent.$t("canvas-layers-add"),
    icon: "plus",
    onSelect: () => emits("addLayer"),
  },
  {
    label: fluent.$t("canvas-layers-remove", { name: selectedLayerDisplayName.value }),
    icon: "trash",
    disabled: props.layers.length <= 1,
    onSelect: () => emits("removeLayer", modelValue.value),
  },
  {
    label: fluent.$t("canvas-layers-merge-down"),
    icon: "layer-merge-down",
    disabled: !canMergeDown.value,
    onSelect: () => emits("mergeLayerDown", modelValue.value),
  },
  {
    label: fluent.$t("canvas-layers-merge-visible"),
    icon: "layers-merge",
    disabled: !canMergeVisible.value,
    onSelect: () => emits("mergeVisibleLayers"),
  },
]);

const treeContainer = useTemplateRef<HTMLElement>("tree-container");
const treeRootEl = computed(() => treeContainer.value?.querySelector<HTMLElement>('[role="tree"]') ?? null);
const { option: setSortableOption } = useSortable(treeRootEl, [], {
  animation: 100,
  disabled: true, // Sortable is disabled by default.
  forceFallback: true, // Use custom implementation instead of built-in HTML5 features.
  avoidImplicitDeselect: true, // Don't deselect items on click outside.
  watchElement: true, // Watch for the the provided element, as it is rendered conditionally, so its ref isn't resolved on setup.
  // Ignore nested tree items (_stitch_ layers): only top-level _custom_ layers should be draggable.
  // Also ignore the name being edited, so its text can be selected with the mouse.
  filter: '[role="treeitem"]:not([aria-level="1"]), input',
  preventOnFilter: false,
  onUpdate({ from, item, oldIndex, newIndex }) {
    if (oldIndex === undefined || newIndex === undefined) return;

    // Restore the original item positions in the DOM to let Vue to properly render the tree.
    removeNode(item);
    insertNodeAt(from, item, oldIndex);

    nextTick(() => emits("moveLayer", oldIndex, newIndex));
  },
});
watchEffect(() => {
  setSortableOption("disabled", props.layers.length <= 1);
});
</script>

<template>
  <div ref="tree-container" :class="$style.root">
    <div :class="$style.header">
      <Icon name="layers" :class="[$style.icon, { [$style.disabled]: disabled }]" />
      <span :class="[$style.title, { [$style.disabled]: disabled }]">
        {{ $t("canvas-layers") }}
      </span>

      <ButtonIcon
        icon="plus"
        color="neutral"
        variant="ghost"
        :disabled="disabled"
        :tooltip="$t('canvas-layers-add')"
        @click="$emit('addLayer')"
      />
      <ButtonIcon
        icon="layer-merge-down"
        color="neutral"
        variant="ghost"
        :disabled="disabled || !canMergeDown"
        :tooltip="$t('canvas-layers-merge-down')"
        @click="emits('mergeLayerDown', modelValue)"
      />
      <ButtonIcon
        icon="layers-merge"
        color="neutral"
        variant="ghost"
        :disabled="disabled || !canMergeVisible"
        :tooltip="$t('canvas-layers-merge-visible')"
        @click="emits('mergeVisibleLayers')"
      />
      <ButtonIcon
        icon="trash"
        color="neutral"
        variant="ghost"
        :disabled="disabled || layers.length <= 1"
        :tooltip="$t('canvas-layers-remove', { name: selectedLayerDisplayName })"
        @click="emits('removeLayer', modelValue)"
      />
    </div>

    <ContextMenu :items="contextMenuItems" :disabled="disabled">
      <Tree v-model="highlightedItem" :items="layerItems" scroll :disabled="disabled" selection-behavior="replace">
        <template #item-label="{ item, level }">
          <Editable
            v-if="level === 1"
            :model-value="item.label"
            :placeholder="item.placeholder"
            activation-mode="dblclick"
            submit-mode="both"
            :class="$style.editable"
            @submit="(value) => emits('renameLayer', item.index, value ?? '')"
          />
          <span v-else :class="$style.label">{{ item.label }}</span>
        </template>

        <template #item-trailing="{ item, disabled: itemDisabled }">
          <Button
            square
            color="neutral"
            variant="ghost"
            size="sm"
            :icon="item.visible ? 'visibility' : 'visibility-off'"
            :disabled="itemDisabled"
            @click.stop="emits('toggleLayerVisibility', item.index, item.toggledVisibility)"
          />
        </template>
      </Tree>
    </ContextMenu>
  </div>
</template>

<style module>
.root {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 1);

  min-height: auto;

  @media (width >= 64rem) {
    min-height: 0;
  }
}

.header {
  display: flex;
  gap: calc(var(--spacing) * 1);
  align-items: center;
}

.icon {
  flex-shrink: 0;

  width: calc(var(--spacing) * 4);
  height: calc(var(--spacing) * 4);
  margin: calc(var(--spacing) * 1.5);
}

.title {
  flex: 1;

  margin-inline-start: calc(var(--spacing) * 1);

  font-size: var(--text-sm);
  font-weight: 500;
}

.disabled {
  opacity: 75%;
}

.editable {
  width: 100%;
  min-width: 0;
}

.label {
  overflow: hidden;

  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
