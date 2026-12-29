<script setup lang="ts">
import {
  Button,
  ButtonIcon,
  ContextMenu,
  DropdownMenu,
  SplitterPanel,
  useConfirm,
  useForwardPropsEmits,
  useRemToPx,
  useToast,
} from "@embroiderly/ui";
import type { ContextMenuItem, DropdownMenuItem, SplitterPanelProps, SplitterPanelEmits } from "@embroiderly/ui";

import { useElementSize } from "@vueuse/core";
import { round } from "es-toolkit";
import { computed, nextTick, reactive, ref, shallowRef, useTemplateRef, watch } from "vue";

import { PaletteCatalog, PaletteDisplaySettings, PaletteList, PaletteListItem } from "~/components/palette/";
import { StitchSymbols } from "~/components/symbols/";
import { useEditorModals, useI18n, usePaletteSymbols } from "~/composables/";
import {
  PaletteItem,
  PaletteOrder,
  PaletteSettings,
  SortPaletteBy,
  Symbol,
  findUnusedPalindexes,
  orderPaletteItems,
} from "~/lib/pattern/";
import type { BrandPaletteItem } from "~/lib/pattern/";
import { PaletteMode, useEditorStateStore, usePatternStore } from "~/stores/";

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface WorkspacePalettePanelProps extends SplitterPanelProps {}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface WorkspacePalettePanelEmits extends SplitterPanelEmits {}

const props = defineProps<WorkspacePalettePanelProps>();
const emits = defineEmits<WorkspacePalettePanelEmits>();

const splitterPanelProps = useForwardPropsEmits(props, emits);

const editorStateStore = useEditorStateStore();
const patternStore = usePatternStore();

const { fluent } = useI18n();
const toast = useToast();
const confirm = useConfirm();
const modals = useEditorModals();
const { pickFreeSymbol } = usePaletteSymbols();

const panel = useTemplateRef("panel");

const collapsed = computed(() => editorStateStore.palettePanelCollapsed);
const disabled = computed(() => patternStore.pattern.isNil);
const paletteIsEmpty = computed(() => patternStore.pattern.palette.length === 0);

const sectionVisibility = reactive({
  paletteDisplaySettings: false,
  paletteCatalog: false,
  stitchSymbols: false,
});

const sectionsOpen = computed(() => Object.values(sectionVisibility).some(Boolean));

/** The default and minimal widths (in rem) of the area with the sections. */
const SECTIONS_DEFAULT_WIDTH = 19;
const SECTIONS_MIN_WIDTH = 14;
/** The minimal width (in rem) of the palette list next to the sections, so its buttons fit. */
const LIST_MIN_WIDTH = 11;

const { remToPx } = useRemToPx();
const { width: splitterWidth } = useElementSize(
  computed(() => (panel.value?.$el as HTMLElement | undefined)?.parentElement),
);

/** The size of the panel before the sections were opened, and the width of the palette list next to them. */
const listOnlySize = shallowRef<{ percent: number; px: number }>();

function percentWithSections(sectionsWidth: number) {
  if (!listOnlySize.value || splitterWidth.value <= 0) return undefined;
  return Math.min(((listOnlySize.value.px + remToPx(sectionsWidth)) / splitterWidth.value) * 100, 90);
}

/** With the sections open, the panel gets wider, but the palette list keeps its width. */
const panelSizeProps = computed(() => {
  if (!sectionsOpen.value) return {};
  const minSize = percentWithSections(SECTIONS_MIN_WIDTH);
  return minSize === undefined ? {} : { minSize, collapsible: false };
});

watch(sectionsOpen, async (open) => {
  // Read the saved size first: changing the minimal size of the panel resizes it too.
  const savedSize = editorStateStore.palettePanelEditingSize;
  const previousSize = listOnlySize.value?.percent;

  const percent = panel.value?.getSize() ?? 0;
  listOnlySize.value = open
    ? { percent, px: Math.max((percent / 100) * splitterWidth.value, remToPx(LIST_MIN_WIDTH)) }
    : undefined;
  await nextTick();

  const size = open ? (savedSize ?? percentWithSections(SECTIONS_DEFAULT_WIDTH)) : previousSize;
  if (size !== undefined) panel.value?.resize(size);
});

function handleResize(size: number) {
  if (sectionsOpen.value) editorStateStore.palettePanelEditingSize = round(size, 2);
  else editorStateStore.palettePanelSize = round(size, 2);
}

/** Palette items in the order chosen by the user. It's only a view: the order in the pattern doesn't change. */
const orderedPaletteItems = computed(() =>
  orderPaletteItems(patternStore.pattern.palette.itemsInVisualOrder, editorStateStore.paletteOrder),
);
const paletteOrderOptions = computed(() => [
  { value: PaletteOrder.Custom, label: fluent.$t("palette-order-custom") },
  { value: PaletteOrder.Number, label: fluent.$t("palette-order-number") },
  { value: PaletteOrder.Saturation, label: fluent.$t("palette-order-saturation") },
  { value: PaletteOrder.Hue, label: fluent.$t("palette-order-hue") },
]);

const paletteDisplaySettings = ref(new PaletteSettings());
const effectiveDisplaySettings = computed(() => {
  if (collapsed.value) return { ...paletteDisplaySettings.value, columnsNumber: 1, colorOnly: true };
  // Thread brands are never shown in the workspace palette to keep it compact (they are still in the tooltip).
  return new PaletteSettings({ ...paletteDisplaySettings.value, showColorBrands: false });
});
watch(
  () => patternStore.pattern.paletteDisplaySettings,
  (settings) => {
    if (settings) paletteDisplaySettings.value = settings;
  },
  { immediate: true },
);

/** The palette item (actual index) which was right-clicked last. */
const contextMenuTarget = shallowRef<number>();

/** Asks a Yes/No question. Resolves to `true` only if the user answered "Yes". */
async function confirmYesNo(title: string, description: string) {
  const accepted = await confirm.open({
    title,
    description,
    yesButton: { label: fluent.$t("confirm-yes") },
    noButton: { label: fluent.$t("confirm-no") },
  }).result;
  return accepted === true;
}

function paletteItemTitle(palindex: number) {
  return patternStore.pattern.palette.get(palindex)?.getTitle() ?? "";
}

/** Menu entries to merge colors and to clean up the palette. */
const paletteCleanupMenuOptions = computed<ContextMenuItem[]>(() => {
  const selected = editorStateStore.selectedPaletteItemIndex;
  const target = contextMenuTarget.value;
  return [
    {
      label: fluent.$t("palette-ctx-menu-merge-into-selected"),
      disabled: selected === undefined || target === undefined || selected === target,
      onSelect: () => {
        if (selected !== undefined && target !== undefined) handleMergePaletteItems(target, selected);
      },
    },
    {
      label: fluent.$t("palette-ctx-menu-delete-unused"),
      disabled: !patternStore.pattern.palette.length,
      onSelect: handleRemoveUnusedPaletteItems,
    },
  ];
});

const paletteContextMenuOptions = computed<ContextMenuItem[][]>(() => {
  const {
    columnsNumber,
    colorOnly,
    showStitchSymbols,
    stitchSymbolsOnContrastBackground,
    showColorNumbers,
    showColorNames,
  } = paletteDisplaySettings.value;
  return [
    [
      {
        label: fluent.$t("palette-edit"),
        onSelect() {
          editorStateStore.paletteMode = PaletteMode.Editing;
        },
      },
    ],
    paletteCleanupMenuOptions.value,
    [
      {
        label: fluent.$t("palette-highlight-selected-color"),
        type: "checkbox",
        checked: editorStateStore.highlightSelectedColor,
        onSelect() {
          editorStateStore.highlightSelectedColor = !editorStateStore.highlightSelectedColor;
        },
      },
      {
        label: fluent.$t("palette-floss-usage"),
        onSelect() {
          modals.flossUsageModal.open({ pattern: patternStore.pattern });
        },
      },
    ],
    [
      {
        label: fluent.$t("palette-display-options"),
        children: [
          [
            {
              label: fluent.$t("palette-columns-number"),
              children: [1, 2, 3, 4, 5, 6, 7, 8].map<ContextMenuItem>((n) => ({
                label: n.toString(),
                type: "checkbox",
                checked: columnsNumber === n,
                onSelect: (event) => {
                  event.preventDefault();
                  paletteDisplaySettings.value = new PaletteSettings({
                    ...paletteDisplaySettings.value,
                    columnsNumber: n,
                  });
                },
              })),
            },
          ],
          [
            {
              label: fluent.$t("palette-color-only"),
              type: "checkbox",
              checked: colorOnly,
              onSelect: (event) => {
                event.preventDefault();
                paletteDisplaySettings.value = new PaletteSettings({
                  ...paletteDisplaySettings.value,
                  colorOnly: !colorOnly,
                });
              },
            },
          ],
          [
            {
              label: fluent.$t("palette-show-stitch-symbols"),
              type: "checkbox",
              checked: showStitchSymbols,
              disabled: colorOnly,
              onSelect: (event) => {
                event.preventDefault();
                paletteDisplaySettings.value = new PaletteSettings({
                  ...paletteDisplaySettings.value,
                  showStitchSymbols: !showStitchSymbols,
                });
              },
            },
            {
              label: fluent.$t("palette-contrast-stitch-symbols"),
              type: "checkbox",
              checked: stitchSymbolsOnContrastBackground,
              disabled: colorOnly,
              onSelect: (event) => {
                event.preventDefault();
                paletteDisplaySettings.value = new PaletteSettings({
                  ...paletteDisplaySettings.value,
                  stitchSymbolsOnContrastBackground: !stitchSymbolsOnContrastBackground,
                });
              },
            },
          ],
          [
            {
              label: fluent.$t("palette-show-number"),
              type: "checkbox",
              checked: showColorNumbers,
              disabled: colorOnly,
              onSelect: (event) => {
                event.preventDefault();
                paletteDisplaySettings.value = new PaletteSettings({
                  ...paletteDisplaySettings.value,
                  showColorNumbers: !showColorNumbers,
                });
              },
            },
            {
              label: fluent.$t("palette-show-name"),
              type: "checkbox",
              checked: showColorNames,
              disabled: colorOnly,
              onSelect: (event) => {
                event.preventDefault();
                paletteDisplaySettings.value = new PaletteSettings({
                  ...paletteDisplaySettings.value,
                  showColorNames: !showColorNames,
                });
              },
            },
          ],
        ],
      },
    ],
  ];
});
const paletteEditingContextMenuOptions = computed<ContextMenuItem[][]>(() => {
  const palsize = patternStore.pattern.palette.length ?? 0;
  return [
    palettePanelsMenuOptions.value,
    [
      {
        label: fluent.$t("palette-ctx-menu-sort-by"),
        disabled: !palsize,
        children: [
          {
            label: fluent.$t("palette-ctx-menu-sort-by-brand-and-number"),
            onSelect: () => patternStore.sortPaletteBy(SortPaletteBy.BrandAndNumber),
          },
        ],
      },
    ],
    [
      {
        label: fluent.$t("palette-ctx-menu-delete-selected", {
          selected: editorStateStore.selectedPaletteItemIndex === undefined ? 0 : 1,
        }),
        disabled: !palsize || editorStateStore.selectedPaletteItemIndex === undefined,
        onSelect: () => {
          if (editorStateStore.selectedPaletteItemIndex !== undefined) {
            handleRemovePaletteItem(editorStateStore.selectedPaletteItemIndex);
          }
        },
      },
      {
        label: fluent.$t("palette-ctx-menu-delete-all"),
        disabled: !palsize,
        onSelect: () => {
          if (palsize) {
            handleRemovePaletteItem(...Array.from({ length: palsize }).keys());
          }
        },
      },
    ],
    paletteCleanupMenuOptions.value,
    [{ label: fluent.$t("palette-save"), onSelect: () => (editorStateStore.paletteMode = PaletteMode.Regular) }],
  ];
});

const palettePanelsMenuOptions = computed<DropdownMenuItem[]>(() => [
  {
    label: fluent.$t("palette-display-options"),
    onSelect: () => {
      editorStateStore.paletteMode = PaletteMode.Editing;
      sectionVisibility.paletteDisplaySettings = !sectionVisibility.paletteDisplaySettings;
    },
  },
  {
    label: fluent.$t("palette-catalog"),
    onSelect: () => {
      editorStateStore.paletteMode = PaletteMode.Editing;
      sectionVisibility.paletteCatalog = !sectionVisibility.paletteCatalog;
    },
  },
  {
    label: fluent.$t("stitch-symbols"),
    onSelect: () => {
      editorStateStore.paletteMode = PaletteMode.Editing;
      sectionVisibility.stitchSymbols = !sectionVisibility.stitchSymbols;
    },
  },
]);

watch(
  () => editorStateStore.paletteMode,
  async (value) => {
    if (value === PaletteMode.Regular) {
      sectionVisibility.paletteDisplaySettings = false;
      sectionVisibility.paletteCatalog = false;
      sectionVisibility.stitchSymbols = false;
      await updatePaletteDisplaySettings();

      // Restore collapsed state when exiting editing mode.
      if (editorStateStore.palettePanelCollapsed) panel.value?.collapse();
    } else {
      // Forcibly expand the panel and open the colors and symbols when entering editing mode.
      panel.value?.expand();
      // Let the panel expand first, since the palette list keeps that width.
      await nextTick();
      sectionVisibility.paletteCatalog = true;
      sectionVisibility.stitchSymbols = true;
    }
  },
);

watch(collapsed, (value) => {
  if (value) panel.value?.collapse();
  else panel.value?.expand();
});

async function handleSetSymbol({ fontFamily, codePoint }: { fontFamily: string; codePoint: number }) {
  const palindex = editorStateStore.selectedPaletteItemIndex;
  if (palindex === undefined) {
    toast.add({ title: fluent.$t("stitch-symbols-no-palitem-selected"), color: "warning" });
    return;
  }

  // The same symbol may be used by several colors, but the user has to confirm it.
  const items = patternStore.pattern.palette.items;
  const owner = items.findIndex(
    (pi, index) => index !== palindex && pi.symbol?.font === fontFamily && pi.symbol?.code === codePoint,
  );
  if (owner !== -1) {
    const accepted = await confirmYesNo(
      fluent.$t("stitch-symbols-duplicate-title"),
      fluent.$t("stitch-symbols-duplicate-description", { color: paletteItemTitle(owner) }),
    );
    if (!accepted) return;
  }

  const symbol = new Symbol({ code: codePoint, font: fontFamily });
  await patternStore.setPaletteItemSymbol(palindex, symbol);
}

function handleUnsetSymbol({ fontFamily, codePoint }: { fontFamily: string; codePoint: number }) {
  const items = patternStore.pattern.palette.items;
  const hasSymbol = (index: number) =>
    items[index]?.symbol?.font === fontFamily && items[index]?.symbol?.code === codePoint;

  // A symbol can be shared by several colors: prefer the selected one.
  const selected = editorStateStore.selectedPaletteItemIndex;
  const palindex = selected !== undefined && hasSymbol(selected) ? selected : items.findIndex((_, i) => hasSymbol(i));
  if (palindex === -1) return;

  patternStore.setPaletteItemSymbol(palindex, undefined);
}

async function handleReplacePaletteItemThread(thread: BrandPaletteItem) {
  const palindex = editorStateStore.selectedPaletteItemIndex;
  if (palindex === undefined) {
    toast.add({ title: fluent.$t("stitch-symbols-no-palitem-selected"), color: "warning" });
    return;
  }

  const items = patternStore.pattern.palette.items;
  // Replacing a color with itself changes nothing.
  if (items[palindex]?.brand === thread.brand && items[palindex]?.number === thread.number) return;

  // The same color may be in the palette several times, but the user has to confirm it.
  const exists = items.some((pi) => pi.brand === thread.brand && pi.number === thread.number);
  if (exists) {
    const accepted = await confirmYesNo(
      fluent.$t("palette-duplicate-color-title"),
      fluent.$t("palette-duplicate-color-description", { color: thread.getTitle() }),
    );
    if (!accepted) return;
  }

  await patternStore.setPaletteItemThread(palindex, thread);
}

async function handleAddPaletteItem(catalogItem: PaletteItem) {
  const items = patternStore.pattern.palette.items;
  // The same color may be in the palette several times, but the user has to confirm it.
  const exists = items.some((pi) => pi.brand === catalogItem.brand && pi.number === catalogItem.number);
  if (exists) {
    const accepted = await confirmYesNo(
      fluent.$t("palette-duplicate-color-title"),
      fluent.$t("palette-duplicate-color-description", { color: catalogItem.getTitle() }),
    );
    if (!accepted) return;
  }

  // Every new color gets a symbol right away, so there are no colors without symbols.
  const symbol = catalogItem.symbol ?? (await pickFreeSymbol(patternStore.pattern.palette.items));
  const palitem = new PaletteItem(catalogItem.index, {
    brand: catalogItem.brand,
    number: catalogItem.number,
    name: catalogItem.name,
    color: catalogItem.hex.slice(1),
    blends: catalogItem.blends ?? null,
    symbol: symbol ? { code: symbol.code, font: symbol.font } : null,
  });
  await patternStore.addPaletteItem(palitem);

  if (editorStateStore.selectedPaletteItemIndex !== undefined) return;

  const insertedIndex = patternStore.pattern.palette.items.findIndex(
    (pi) => pi.brand === palitem.brand && pi.number === palitem.number,
  );
  if (insertedIndex !== -1) editorStateStore.selectedPaletteItemIndex = insertedIndex;
}

async function handleRemovePaletteItem(...indexes: number[]) {
  await patternStore.removePaletteItem(...indexes);

  const selected = editorStateStore.selectedPaletteItemIndex;
  if (selected !== undefined) {
    if (indexes.includes(selected)) {
      // Jump to the new first or last item if the selected one is removed.
      const newLength = patternStore.pattern.palette.items.length - indexes.length;
      editorStateStore.selectedPaletteItemIndex =
        newLength <= 0 ? undefined : Math.min(selected - indexes.filter((i) => i < selected).length, newLength - 1);
    } else {
      // Adjust the selected index if items before it are removed.
      const removedBefore = indexes.reduce((n, i) => n + (i < selected ? 1 : 0), 0);
      if (removedBefore > 0) editorStateStore.selectedPaletteItemIndex = selected - removedBefore;
    }
  }
}

async function handleMergePaletteItems(from: number, into: number) {
  const accepted = await confirmYesNo(
    fluent.$t("palette-merge-title"),
    fluent.$t("palette-merge-description", { from: paletteItemTitle(from), into: paletteItemTitle(into) }),
  );
  if (!accepted) return;

  await patternStore.mergePaletteItems(from, into);
  // `into` moves up by one if the removed color was before it.
  editorStateStore.selectedPaletteItemIndex = into > from ? into - 1 : into;
}

async function handleRemoveUnusedPaletteItems() {
  const unused = findUnusedPalindexes(patternStore.pattern.palette.length, patternStore.pattern.layers.items);
  if (!unused.length) {
    toast.add({ title: fluent.$t("palette-delete-unused-none"), color: "info" });
    return;
  }

  const accepted = await confirmYesNo(
    fluent.$t("palette-delete-unused-title"),
    fluent.$t("palette-delete-unused-description", {
      count: unused.length,
      colors: unused.map((palindex) => paletteItemTitle(palindex)).join(", "),
    }),
  );
  if (!accepted) return;

  await handleRemovePaletteItem(...unused);
}

async function updatePaletteDisplaySettings() {
  if (paletteDisplaySettings.value.equals(patternStore.pattern.paletteDisplaySettings)) return;
  await patternStore.updatePaletteDisplaySettings(paletteDisplaySettings.value);
}
</script>

<template>
  <SplitterPanel
    ref="panel"
    v-bind="{ ...splitterPanelProps, ...panelSizeProps }"
    tabindex="-1"
    :class="[$style.panel, { [$style.editing]: editorStateStore.paletteMode === PaletteMode.Editing }]"
    :style="{ overflow: collapsed ? undefined : 'visible clip' }"
    @keydown.escape="editorStateStore.paletteMode = PaletteMode.Regular"
    @resize="handleResize"
  >
    <ContextMenu
      :disabled="disabled"
      :items="
        editorStateStore.paletteMode === PaletteMode.Editing
          ? paletteEditingContextMenuOptions
          : paletteContextMenuOptions
      "
      @update:open="(isOpen) => !isOpen && updatePaletteDisplaySettings()"
    >
      <PaletteList
        v-model="editorStateStore.selectedPaletteItemIndex"
        :options="orderedPaletteItems"
        :option-value="(pi) => patternStore.pattern.palette.items.indexOf(pi)"
        :display-settings="effectiveDisplaySettings"
        :disabled="disabled"
        :draggable="
          editorStateStore.paletteMode === PaletteMode.Editing && editorStateStore.paletteOrder === PaletteOrder.Custom
        "
        selection-behavior="replace"
        :class="[$style.list, { [$style.fixed]: listOnlySize }]"
        :style="{ '--palette-list-width': `${listOnlySize?.px}px` }"
        @option-contextmenu="
          ({ palitem }) => (contextMenuTarget = patternStore.pattern.palette.items.indexOf(palitem as PaletteItem))
        "
        @reorder="({ oldPosition, newPosition }) => patternStore.reorderPaletteItems(oldPosition, newPosition)"
      >
        <template #header>
          <div
            v-if="editorStateStore.paletteMode === PaletteMode.Editing"
            :class="$style.header"
            @contextmenu.stop.prevent
          >
            <Button
              data-tour="palette-save"
              icon="check"
              :label="$t('palette-save')"
              :class="$style.save"
              @click="
                () => {
                  editorStateStore.paletteMode = PaletteMode.Regular;
                }
              "
            />
            <DropdownMenu :items="palettePanelsMenuOptions" :content="{ align: 'end' }">
              <Button icon="menu" :aria-label="$t('palette-panel-menu')" />
            </DropdownMenu>
          </div>
          <div v-else :class="[$style.info, { [$style.collapsed]: collapsed }]" @contextmenu.stop.prevent>
            <span v-show="!collapsed" :class="$style.size">
              {{ $t("palette-size", { size: patternStore.pattern.palette.length ?? 0 }) }}
            </span>

            <ButtonIcon
              data-tour="palette-edit"
              variant="ghost"
              color="neutral"
              icon="palette"
              :disabled="disabled"
              :tooltip="$t('palette-edit')"
              :delay-duration="200"
              :class="{ [$style.rainbow]: paletteIsEmpty && !disabled }"
              @click="
                () => {
                  editorStateStore.paletteMode =
                    editorStateStore.paletteMode === PaletteMode.Editing ? PaletteMode.Regular : PaletteMode.Editing;
                }
              "
            />
          </div>
        </template>

        <template #option="{ option: paletteItem, selected, displaySettings }">
          <PaletteListItem
            :palette-item="paletteItem"
            :selected="selected"
            :display-settings="displaySettings"
            :class="{ [$style.centered]: collapsed }"
          >
            <template v-if="collapsed || (!displaySettings.colorOnly && displaySettings.showStitchSymbols)">
              <span
                v-if="paletteItem.symbol"
                :class="[$style.symbol, { [$style.contrast]: displaySettings.stitchSymbolsOnContrastBackground }]"
                :style="{ fontFamily: paletteItem.symbol.font }"
              >
                {{ paletteItem.symbol.char }}
              </span>
              <!-- If the palete item doesn't have a stitch symbol, render an empty `span`, so that the title is properly aligned with those with symbols. -->
              <span v-else :class="$style.symbol"></span>
            </template>
          </PaletteListItem>
        </template>

        <template v-if="editorStateStore.paletteMode === PaletteMode.Editing" #footer>
          <div role="group" :aria-label="$t('palette-order')" :class="$style.order" @contextmenu.stop.prevent>
            <span>{{ $t("palette-order") }}</span>
            <Button
              v-for="{ value, label } in paletteOrderOptions"
              :key="value"
              size="sm"
              color="neutral"
              :variant="editorStateStore.paletteOrder === value ? 'solid' : 'outline'"
              :aria-pressed="editorStateStore.paletteOrder === value"
              :label="label"
              :class="$style.option"
              @click="
                () => {
                  editorStateStore.paletteOrder = value;
                }
              "
            />
          </div>
        </template>
      </PaletteList>
    </ContextMenu>

    <div v-if="sectionsOpen" :class="$style.sections">
      <PaletteDisplaySettings
        v-if="sectionVisibility.paletteDisplaySettings"
        v-model:settings="paletteDisplaySettings"
        :class="$style.settings"
        @close="sectionVisibility.paletteDisplaySettings = false"
      />

      <PaletteCatalog
        v-if="patternStore.pattern.palette && sectionVisibility.paletteCatalog"
        data-tour="add-color"
        :palette="patternStore.pattern.palette.items"
        :can-replace="editorStateStore.selectedPaletteItemIndex !== undefined"
        :class="$style.section"
        @close="sectionVisibility.paletteCatalog = false"
        @add-palette-item="handleAddPaletteItem"
        @remove-palette-item="handleRemovePaletteItem"
        @replace-palette-item="handleReplacePaletteItemThread"
      />

      <StitchSymbols
        v-if="patternStore.pattern.palette && sectionVisibility.stitchSymbols"
        :symbols="
          patternStore.pattern.palette.items
            .filter((pi) => pi.symbol !== undefined)
            .map((pi) => ({
              codePoint: pi.symbol!.code,
              fontFamily: pi.symbol!.font,
            }))
        "
        :class="$style.section"
        @close="sectionVisibility.stitchSymbols = false"
        @set-symbol="handleSetSymbol"
        @unset-symbol="handleUnsetSymbol"
      />
    </div>
  </SplitterPanel>
</template>

<style module>
.panel {
  display: flex;

  height: 100%;

  outline-style: none;

  &.editing {
    border: 2px solid var(--color-primary);
  }
}

.list {
  flex-grow: 1;

  min-width: 0;

  &.fixed {
    flex: none;

    width: var(--palette-list-width);
  }
}

.order {
  display: flex;
  flex-direction: column;
  row-gap: calc(var(--spacing) * 1);

  font-size: var(--text-xs);
}

button.option[data-slot="base"] {
  justify-content: center;
}

.header {
  display: flex;
  column-gap: calc(var(--spacing) * 1);
}

button.save[data-slot="base"] {
  flex-grow: 1;
  justify-content: center;

  min-width: 0;

  font-size: var(--text-sm);
}

.info {
  /* Lets the palette size label hide in a narrow panel (see the container query below). */
  container-type: inline-size;

  display: flex;
  align-items: center;
  justify-content: space-between;

  &.collapsed {
    justify-content: center;
  }
}

.size {
  overflow: hidden;

  font-size: var(--text-sm);
  text-overflow: ellipsis;
  text-wrap: nowrap;
}

/* In a narrow panel, show only the palette button. */
@container (width < 9rem) {
  .info {
    justify-content: center;
  }

  .size {
    display: none;
  }
}

.rainbow > [data-slot="leading-icon"] {
  animation: var(--animate-rainbow-shine);
}

.centered {
  justify-content: center;
}

.symbol {
  display: inline-flex;
  flex-shrink: 0;
  justify-content: center;

  width: calc(var(--spacing) * 4);
  height: calc(var(--spacing) * 4);

  line-height: 100%;

  &.contrast {
    border-radius: var(--radius-sm);

    color: var(--color-black);

    background-color: var(--color-white);
  }
}

.sections {
  overflow-y: auto;
  display: flex;
  flex: 1 1 0;
  flex-direction: column;

  min-width: 0;
  border-left: 1px solid var(--border-color-default);

  > * + * {
    border-top: 1px solid var(--border-color-default);
  }
}

.settings {
  flex: none;
}

/* The sections share the height, and each one scrolls its own content. */
.section {
  flex: 1 1 0;

  min-height: 14rem;
}
</style>
