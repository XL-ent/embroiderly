<script setup lang="ts">
import { Button, ButtonIcon, Checkbox, Separator } from "@embroiderly/ui";

import { computed, useTemplateRef } from "vue";

import { useI18n } from "~/composables/";
import { MAX_SHADES } from "~/lib/color-correction/";
import type { ColorCorrection } from "~/lib/color-correction/";
import { tools } from "~/lib/tools/";
import {
  PaletteMode,
  useColorCorrectionStore,
  useEditorStateStore,
  usePatternStore,
  useSelectionStore,
} from "~/stores/";

import CorrectionSlider from "./CorrectionSlider.vue";

const colorCorrectionStore = useColorCorrectionStore();
const editorStateStore = useEditorStateStore();
const patternStore = usePatternStore();
const selectionStore = useSelectionStore();

const { fluent } = useI18n();

const disabled = computed(() => patternStore.pattern.isNil || editorStateStore.paletteMode === PaletteMode.Editing);
const target = computed(() => colorCorrectionStore.correction.target);
/** Recoloring the whole layer to a few shades of one color makes no sense. */
const canPick = computed(() => !disabled.value && selectionStore.hasSelection);

const scopeLabel = computed(() => {
  const { scope } = colorCorrectionStore;
  if (patternStore.pattern.isNil) return "";
  if (!scope) return fluent.$t("color-correction-floating");
  return fluent.$t(scope.mask ? "color-correction-scope-selection" : "color-correction-scope-layer", {
    count: scope.size,
  });
});

/** The tolerance is shown only while the magic wand is in use. After it selects something, the move tool is on. */
const showTolerance = computed(() => {
  const isWand = (name: string) => name === tools.SelectMagicWand.name;
  const { selectedTool } = editorStateStore;
  if (selectedTool.name === tools.Move.name) return isWand(selectionStore.lastSelectionTool.name);
  return isWand(selectedTool.name);
});

const panel = useTemplateRef("panel");
/** The pressed button gets disabled and loses the focus, but shortcuts (e.g. undo) work only inside the application. */
function keepFocus() {
  panel.value?.focus({ preventScroll: true });
}

function apply() {
  keepFocus();
  return colorCorrectionStore.apply();
}

function reset() {
  keepFocus();
  colorCorrectionStore.reset();
}

/** Returns a model of an option. */
function option<K extends keyof ColorCorrection>(key: K) {
  return computed({
    get: () => colorCorrectionStore.correction[key],
    set: (value) => colorCorrectionStore.update({ [key]: value }),
  });
}
const brightness = option("brightness");
const contrast = option("contrast");
const saturation = option("saturation");
const strength = option("strength");
const shading = option("shading");
const shades = option("shades");
const paletteOnly = option("paletteOnly");
</script>

<template>
  <aside ref="panel" tabindex="-1" :aria-label="$t('color-correction')" :class="$style.panel">
    <header :class="$style.header">
      <span :class="$style.title">{{ $t("color-correction") }}</span>
      <Button
        square
        size="sm"
        icon="close"
        color="neutral"
        variant="ghost"
        :aria-label="$t('color-correction-close')"
        @click="() => colorCorrectionStore.toggle(false)"
      />
    </header>

    <div :class="$style.body">
      <div :class="$style.scope">
        <span :class="$style.hint" data-testid="color-correction-scope">{{ scopeLabel }}</span>
        <template v-if="colorCorrectionStore.scope?.mask">
          <Button
            size="sm"
            color="neutral"
            variant="outline"
            label="−1"
            :title="$t('color-correction-shrink')"
            :aria-label="$t('color-correction-shrink')"
            @click="() => colorCorrectionStore.resizeSelection('shrink')"
          />
          <Button
            size="sm"
            color="neutral"
            variant="outline"
            label="+1"
            :title="$t('color-correction-grow')"
            :aria-label="$t('color-correction-grow')"
            @click="() => colorCorrectionStore.resizeSelection('grow')"
          />
        </template>
      </div>
      <CorrectionSlider
        v-if="showTolerance"
        v-model="colorCorrectionStore.wandTolerance"
        :label="$t('color-correction-tolerance')"
      />

      <Separator />

      <CorrectionSlider
        v-model="brightness"
        :min="-1"
        :label="$t('color-correction-brightness')"
        :disabled="disabled"
      />
      <CorrectionSlider v-model="contrast" :min="-1" :label="$t('color-correction-contrast')" :disabled="disabled" />
      <CorrectionSlider
        v-model="saturation"
        :min="-1"
        :label="$t('color-correction-saturation')"
        :disabled="disabled"
      />

      <Separator />

      <div :class="$style.target">
        <span :class="$style.name">{{ $t("color-correction-target") }}</span>
        <ButtonIcon
          icon="eyedropper"
          color="neutral"
          :variant="colorCorrectionStore.picking ? 'solid' : 'outline'"
          :tooltip="$t('color-correction-target-pick')"
          :aria-pressed="colorCorrectionStore.picking"
          :disabled="!canPick"
          @click="
            () => {
              colorCorrectionStore.picking = !colorCorrectionStore.picking;
            }
          "
        />
      </div>
      <div v-if="target" :class="$style.target">
        <span :class="$style.swatch" :style="{ backgroundColor: target.hex }"></span>
        <span :class="$style.name" :title="target.getTitle()" data-testid="color-correction-target">
          {{ target.getTitle() }}
        </span>
        <Button
          square
          size="sm"
          icon="close"
          color="neutral"
          variant="ghost"
          :aria-label="$t('color-correction-target-remove')"
          @click="() => colorCorrectionStore.update({ target: undefined })"
        />
      </div>
      <span v-if="!canPick" :class="$style.hint">{{ $t("color-correction-target-select-hint") }}</span>
      <span v-else-if="colorCorrectionStore.picking" :class="$style.hint">
        {{ $t("color-correction-target-pick-hint") }}
      </span>
      <template v-if="target">
        <CorrectionSlider v-model="strength" :label="$t('color-correction-strength')" :disabled="disabled" />
        <CorrectionSlider v-model="shading" :label="$t('color-correction-shading')" :disabled="disabled" />
        <CorrectionSlider
          v-model="shades"
          :min="1"
          :max="MAX_SHADES"
          :step="1"
          :percent="false"
          :label="$t('color-correction-shades')"
          :disabled="disabled"
        />
      </template>

      <Separator />

      <Checkbox v-model="paletteOnly" :label="$t('color-correction-palette-only')" :disabled="disabled" />
    </div>

    <footer :class="$style.footer">
      <Button
        size="sm"
        :label="$t('color-correction-apply')"
        :disabled="!colorCorrectionStore.change"
        @click="() => apply()"
      />
      <Button
        size="sm"
        color="neutral"
        variant="ghost"
        :label="$t('color-correction-reset')"
        :disabled="!colorCorrectionStore.changed"
        @click="() => reset()"
      />
    </footer>
  </aside>
</template>

<style module>
.panel {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;

  width: calc(var(--spacing) * 52);
  min-height: 0;
  border-inline-start: 1px solid var(--border-color-default);

  outline: none;
}

.header,
.footer,
.scope,
.target {
  display: flex;
  gap: calc(var(--spacing) * 1.5);
  align-items: center;
}

.header {
  padding-block: calc(var(--spacing) * 1);
  padding-inline: calc(var(--spacing) * 2) calc(var(--spacing) * 1);
}

.title {
  flex: 1;

  font-size: var(--text-sm);
  font-weight: 600;
}

.body {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 2.5);

  padding: calc(var(--spacing) * 2);
}

.footer {
  padding: calc(var(--spacing) * 2);
  border-top: 1px solid var(--border-color-default);
}

.hint {
  flex: 1;

  font-size: var(--text-xs);
  color: var(--text-color-muted);

  .body > & {
    flex: none;
  }
}

.name {
  overflow: hidden;
  flex: 1;

  font-size: var(--text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.swatch {
  flex-shrink: 0;

  width: 1em;
  height: 1em;
  border: 1px solid var(--border-color-default);
  border-radius: 2px;
}
</style>
