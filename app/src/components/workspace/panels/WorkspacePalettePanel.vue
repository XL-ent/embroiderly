<script setup lang="ts">
import {
  Button,
  ButtonIcon,
  ContextMenu,
  DropdownMenu,
  SplitterPanel,
  useConfirm,
  useForwardPropsEmits,
  useToast,
} from "@embroiderly/ui";
import type { ContextMenuItem, DropdownMenuItem, SplitterPanelProps, SplitterPanelEmits } from "@embroiderly/ui";

import { computed, reactive, ref, shallowRef, useTemplateRef, watch } from "vue";

import { PaletteCatalog, PaletteDisplaySettings, PaletteList, PaletteListItem } from "~/components/palette/";
import { StitchSymbols } from "~/components/symbols/";
import { useEditor, useEditorModals, useI18n } from "~/composables/";
import { PaletteItem, PaletteSettings, SortPaletteBy, Symbol, findUnusedPalindexes } from "~/lib/pattern/";
import type { BrandPaletteItem } from "~/lib/pattern/";
import { LoggerService } from "~/services/";
import { PaletteMode, useEditorStateStore, usePatternStore } from "~/stores/";
import { addSymbolFonts } from "~/utils/font-face.ts";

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
const { files } = useEditor();

const panel = useTemplateRef("panel");

const collapsed = computed(() => editorStateStore.palettePanelCollapsed);
const disabled = computed(() => patternStore.pattern.isNil);
const paletteIsEmpty = computed(() => patternStore.pattern.palette.length === 0);

const sectionVisibility = reactive({
  paletteDisplaySettings: false,
  paletteCatalog: false,
  stitchSymbols: false,
});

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
      // Forcibly expand the panel and open the palette catalog when entering editing mode.
      panel.value?.expand();
      sectionVisibility.paletteCatalog = true;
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

const DEFAULT_SYMBOL_FONT = "Ursasoftware";

/** Loads a symbol font into the document if it is not loaded yet, so its symbols can be rendered. */
async function ensureSymbolFontLoaded(font: string) {
  for (const fontFace of document.fonts) {
    if (fontFace.family.replaceAll('"', "") === font) return;
  }
  // @ts-expect-error The `FontFace` constructor do accept `TypedArray`s.
  const fontFace = new FontFace(font, await files.loadFontContent(font));
  addSymbolFonts(await fontFace.load());
}

/**
 * Picks the first symbol that no palette item uses yet.
 * It is taken from the font most palette symbols use, so new symbols look like the existing ones.
 */
async function pickFreeSymbol(): Promise<Symbol | undefined> {
  const items = patternStore.pattern.palette.items;

  const fontUsage = new Map<string, number>();
  for (const pi of items) if (pi.symbol) fontUsage.set(pi.symbol.font, (fontUsage.get(pi.symbol.font) ?? 0) + 1);
  const font = [...fontUsage.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? DEFAULT_SYMBOL_FONT;

  try {
    const usedCodes = new Set(items.filter((pi) => pi.symbol?.font === font).map((pi) => pi.symbol!.code));
    // Skip the space and control characters.
    const code = Array.from(await files.loadFontCodePoints(font)).find((cp) => cp > 0x20 && !usedCodes.has(cp));
    if (code === undefined) return undefined;

    await ensureSymbolFontLoaded(font);
    return new Symbol({ code, font });
  } catch (err) {
    LoggerService.error(`Failed to pick a symbol from the font "${font}": ${err}`);
    return undefined;
  }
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
  const symbol = catalogItem.symbol ?? (await pickFreeSymbol());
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
    v-bind="splitterPanelProps"
    tabindex="-1"
    :class="[$style.panel, { [$style.editing]: editorStateStore.paletteMode === PaletteMode.Editing }]"
    :style="{ overflow: collapsed ? undefined : 'visible clip' }"
    @keydown.escape="editorStateStore.paletteMode = PaletteMode.Regular"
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
        :options="patternStore.pattern.palette.itemsInVisualOrder"
        :option-value="(pi) => patternStore.pattern.palette.items.indexOf(pi)"
        :display-settings="effectiveDisplaySettings"
        :disabled="disabled"
        :draggable="editorStateStore.paletteMode === PaletteMode.Editing"
        selection-behavior="replace"
        :class="$style.list"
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
      </PaletteList>
    </ContextMenu>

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
}

.header {
  display: flex;
  column-gap: calc(var(--spacing) * 1);
}

button.save[data-slot="base"] {
  flex-grow: 1;
  justify-content: center;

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

.settings {
  border-left: 1px solid var(--border-color-default);
}

.section {
  min-width: max-content;
  border-left: 1px solid var(--border-color-default);
}
</style>
