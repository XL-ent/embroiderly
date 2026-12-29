import { App, useToast } from "@embroiderly/ui";

import { v4 as uuidV4 } from "uuid";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { defineComponent } from "vue";

import { EditorWorkspaceFooter } from "~/components/workspace/layout/";
import { FullStitch, FullStitchKind, Layer, Layers, PaletteItem, Pattern } from "~/lib/pattern/";
import { SelectionMask } from "~/lib/selection/";
import { useEditorStateStore, usePatternStore, useSelectionStore } from "~/stores/";
import { renderComponent } from "~test-utils/render-component.ts";

const FooterWrapper = defineComponent({
  components: { App, EditorWorkspaceFooter },
  setup: () => void useSelectionStore(),
  template: `<App><EditorWorkspaceFooter /></App>`,
});

const cross = (x: number, palindex: number) => new FullStitch({ x, y: 0, palindex, kind: FullStitchKind.Full });

/** Two crosses on the bottom layer, the top one is empty. The first three cells are selected. */
async function setup() {
  const bottom = new Layer(0, { name: "Bottom" });
  const top = new Layer(1, { name: "Top" });
  const pattern = new Pattern({ id: uuidV4(), layers: new Layers([bottom, top]) });
  for (const [i, color] of ["C04040", "208020"].entries()) {
    const item = new PaletteItem(i, { brand: "DMC", number: `${i}`, name: "", color, blends: null, symbol: null });
    pattern.insertPaletteItem(i, item);
  }
  bottom.fullstitches.push(cross(0, 0), cross(1, 0));

  const screen = await renderComponent(FooterWrapper, {
    editorContext: true,
    pinia: { initialState: { "embroiderly-pattern": { pattern } }, stubActions: false },
  });
  const patternStore = usePatternStore();
  const replace = vi.spyOn(patternStore, "replaceStitches").mockResolvedValue();
  const editorState = useEditorStateStore();
  editorState.selectedLayerIndex = 0;
  editorState.selectedPaletteItemIndex = 1;
  const store = useSelectionStore();
  store.set(pattern.id, SelectionMask.rect(pattern.fabric.width, pattern.fabric.height, 0, 0, 2, 0));
  return { screen, pattern, bottom, top, store, editorState, replace };
}

const toasts = () => useToast().toasts.value.map(({ id }) => id);

describe("editing of layers", () => {
  beforeEach(() => useToast().clear());

  test("the bucket fills the selection when an empty cell is clicked, and recolors its crosses otherwise", async () => {
    const { store, editorState, replace } = await setup();

    await store.recolorAt(0, 0, false);
    expect(replace).toHaveBeenLastCalledWith(0, [], [cross(0, 1), cross(1, 1)]);

    await store.recolorAt(2, 0, false);
    expect(replace).toHaveBeenLastCalledWith(0, [], [cross(0, 1), cross(1, 1), cross(2, 1)]);

    // The crosses under the cursor are on another layer.
    editorState.selectedLayerIndex = 1;
    await store.recolorAt(0, 0, false);
    expect(replace).toHaveBeenLastCalledWith(1, [], [cross(0, 1), cross(1, 1), cross(2, 1)]);
  });

  test("without a selection, the bucket fills the empty area up to the crosses of the active layer", async () => {
    const { store, pattern, bottom, replace } = await setup();
    const { width, height } = pattern.fabric;
    await store.clear();
    // Closes the first cell of the second row.
    for (const [x, y] of [
      [1, 1],
      [0, 2],
    ])
      bottom.fullstitches.push(new FullStitch({ ...cross(x!, 0), y: y! }));

    await store.recolorAt(0, 1, false);
    expect(replace).toHaveBeenLastCalledWith(0, [], [new FullStitch({ ...cross(0, 1), y: 1 })]);

    await store.recolorAt(5, 5, false);
    expect(replace.mock.lastCall![2]).toHaveLength(width * height - 5);
    expect(replace).toHaveBeenCalledTimes(2);
  });

  test("a fragment is pasted in place into another layer, and shifted into its own one", async () => {
    const { store, pattern, editorState } = await setup();
    await store.copy();
    await store.paste();
    expect(store.floatingOf(pattern)!.fragment.origin).toEqual({ x: 2, y: 2 });
    await store.deleteSelected();

    editorState.selectedLayerIndex = 1;
    await store.paste();
    expect(store.floatingOf(pattern)!.fragment.origin).toEqual({ x: 0, y: 0 });
  });

  test("cutting from a layer without crosses in the selection explains it and keeps the clipboard and the selection", async () => {
    const { store, pattern, editorState, replace } = await setup();
    await store.copy();
    editorState.selectedLayerIndex = 1;
    await store.cut();
    await store.cut();

    expect(toasts()).toEqual(["layer-nothing-selected"]);
    expect(replace).not.toHaveBeenCalled();
    expect(store.active).toBeDefined();
    await store.paste();
    expect(store.floatingOf(pattern)!.fragment.stitches).toHaveLength(2);
  });

  test("a hidden layer is not edited, but a floating fragment is never lost", async () => {
    const { store, pattern, bottom, replace } = await setup();
    await store.copy();
    bottom.visible = false;
    const mask = store.active;

    await store.recolorAt(0, 0, false);
    await store.fill();
    await store.deleteSelected();
    await store.flip("horizontal");
    await store.rotate();
    await store.move(1, 0);
    await store.cut();
    await store.paste();
    expect(replace).not.toHaveBeenCalled();
    expect(store.active).toBe(mask);
    expect(store.floatingOf(pattern)).toBeUndefined();
    expect(toasts()).toEqual(["layer-hidden"]);

    bottom.visible = true;
    await store.paste();
    bottom.visible = false;
    await store.clear();
    expect(replace).toHaveBeenCalledTimes(1);
  });

  test("the footer shows the active layer", async () => {
    const { screen, editorState } = await setup();
    await expect.element(screen.getByTestId("active-layer")).toMatchTextContent("Bottom");
    editorState.selectedLayerIndex = 1;
    await expect.element(screen.getByTestId("active-layer")).toMatchTextContent("Top");
  });

  test("merges visible layers only and tells about covered crosses", async () => {
    const { store, pattern, bottom, top, editorState } = await setup();
    const merge = vi.spyOn(usePatternStore(), "mergeLayers").mockImplementation(() => {
      bottom.fullstitches.pop();
      return Promise.resolve();
    });

    pattern.layers.positions = [1, 0];
    top.visible = false;
    await store.mergeVisibleLayers();
    await store.mergeLayerDown(1);
    expect(merge).not.toHaveBeenCalled();
    expect(toasts()).toEqual(["layer-hidden"]);

    top.visible = true;
    editorState.selectedLayerIndex = 1;
    // There is nothing below the bottom layer.
    await store.mergeLayerDown(0);
    expect(merge).not.toHaveBeenCalled();
    await store.mergeLayerDown(1);
    expect(merge).toHaveBeenLastCalledWith([1, 0]);
    expect(toasts()).toContain("layers-merged");
    await store.mergeVisibleLayers();
    expect(merge).toHaveBeenCalledTimes(2);
  });
});
