<script setup lang="ts">
import { Tooltip } from "@embroiderly/ui";

import { computed } from "vue";

import { BrandPaletteItem, PaletteSettings } from "~/lib/pattern/";
import type { BasePaletteItem } from "~/lib/pattern/";

interface PaletteItemProps {
  paletteItem: BasePaletteItem;
  selected: boolean;
  displaySettings: PaletteSettings;
}

defineOptions({ inheritAttrs: false });

const { paletteItem, selected, displaySettings } = defineProps<PaletteItemProps>();

/**
 * The title split into the main part (brand and number) and the color name.
 * The name is rendered separately, so it can be truncated or hidden in narrow panels while the number stays visible.
 */
const title = computed(() => {
  const full = paletteItem.getTitle(displaySettings);
  if (!(paletteItem instanceof BrandPaletteItem) || paletteItem.blends?.length || !displaySettings.showColorNames) {
    return { main: full, name: "" };
  }

  const main = paletteItem.getTitle(new PaletteSettings({ ...displaySettings, showColorNames: false }));
  if (!main || !paletteItem.name) return { main: full, name: "" };
  return { main, name: `, ${paletteItem.name}` };
});
</script>

<template>
  <Tooltip :text="paletteItem.getTitle()" :delay-duration="200" side="left">
    <div
      v-bind="$attrs"
      :class="$style.root"
      :style="{
        '--palitem-color': paletteItem.hex,

        backgroundColor: 'var(--palitem-color)',
        color: `contrast-color(var(--palitem-color)) !important`,
        outlineColor: selected ? `contrast-color(var(--palitem-color))` : 'transparent',
      }"
    >
      <slot />
      <span v-show="!displaySettings.colorOnly" :class="$style.title">
        <span :class="$style.main">{{ title.main }}</span>
        <span v-if="title.name" :class="$style.name">{{ title.name }}</span>
      </span>
    </div>
  </Tooltip>
</template>

<style module>
.root {
  /* Lets the title react to the item width (see the container query below). */
  container-type: inline-size;

  display: flex;
  gap: calc(var(--spacing) * 2);
  align-items: center;

  width: 100%;
  min-width: 0;
  min-height: calc(var(--spacing) * 7);
  padding-inline: calc(var(--spacing) * 1.5);
  border-radius: var(--radius-md);

  outline-style: solid;
  outline-width: 2px;
  outline-offset: -4px;

  &[data-highlighted] {
    box-shadow: 0 0 0 2px var(--color-primary);
  }
}

.title {
  display: flex;

  min-width: 0;

  white-space: nowrap;
}

.main {
  overflow: hidden;

  text-overflow: ellipsis;
}

.main + .name {
  overflow: hidden;

  min-width: 0;

  text-overflow: ellipsis;
}

.main:has(+ .name) {
  flex-shrink: 0;
}

/* In a narrow item, show only the symbol and the number. */
@container (width < 8rem) {
  .name {
    display: none;
  }
}
</style>
