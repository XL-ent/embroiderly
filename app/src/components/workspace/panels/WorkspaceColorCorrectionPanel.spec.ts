import { App } from "@embroiderly/ui";

import { v4 as uuidV4 } from "uuid";
import { describe, expect, test } from "vitest";
import { defineComponent } from "vue";

import { FullStitch, FullStitchKind, Layer, Layers, PaletteItem, Pattern } from "~/lib/pattern/";
import { SelectionMask } from "~/lib/selection/";
import { useColorCorrectionStore, useEditorStateStore, useSelectionStore } from "~/stores/";
import { renderComponent } from "~test-utils/render-component.ts";
import { withBidi } from "~test-utils/with-bidi";

import WorkspaceColorCorrectionPanel from "./WorkspaceColorCorrectionPanel.vue";

const PanelWrapper = defineComponent({
  components: { App, WorkspaceColorCorrectionPanel },
  template: `<App><WorkspaceColorCorrectionPanel /></App>`,
});

function createPattern() {
  const layer = new Layer(0);
  const pattern = new Pattern({ id: uuidV4(), layers: new Layers([layer]) });
  for (const [i, color] of ["C04040", "208020"].entries()) {
    const item = new PaletteItem(i, { brand: "DMC", number: `${i}`, name: "", color, blends: null, symbol: null });
    pattern.insertPaletteItem(i, item);
    layer.fullstitches.push(new FullStitch({ x: i, y: 0, palindex: i, kind: FullStitchKind.Full }));
  }
  return pattern;
}

async function renderPanel() {
  const pattern = createPattern();
  const screen = await renderComponent(PanelWrapper, {
    editorContext: true,
    pinia: { initialState: { "embroiderly-pattern": { pattern } }, stubActions: false },
  });
  const store = useColorCorrectionStore();
  store.toggle(true);
  return { screen, store, pattern };
}

describe("WorkspaceColorCorrectionPanel", () => {
  test("collapses the canvas panel while it's open", async () => {
    const { store } = await renderPanel();
    const editorStateStore = useEditorStateStore();
    expect(editorStateStore.canvasPanelCollapsed).toBe(true);

    store.toggle(false);
    expect(editorStateStore.canvasPanelCollapsed).toBe(false);
  });

  test("recolors only the selection and resets when it's lost", async () => {
    const { screen, store, pattern } = await renderPanel();
    const { width, height } = pattern.fabric;
    await expect.element(screen.getByText(withBidi`Whole layer: ${2}`)).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Pick a color with the eyedropper" })).toBeDisabled();

    const selectionStore = useSelectionStore();
    selectionStore.set(pattern.id, SelectionMask.rect(width, height, 0, 0, 0, 0));
    await expect.element(screen.getByText(withBidi`Selected: ${1}`)).toBeVisible();

    store.pick(pattern.palette.items[1]!);
    expect([...store.change!.threads].map(([from, to]) => [from, to.number])).toEqual([[0, "1"]]);
    await expect.element(screen.getByRole("button", { name: "Apply" })).toBeEnabled();

    selectionStore.set(pattern.id, undefined);
    expect(store.change).toBeUndefined();
    await expect.element(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
  });
});
