import { App } from "@embroiderly/ui";

import { describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { defineComponent, nextTick } from "vue";

import { tools } from "~/lib/tools/";
import { useSettingsStore } from "~/settings/";
import { WorkspaceLayout, useEditorStateStore } from "~/stores/";
import { renderComponent } from "~test-utils/render-component.ts";

import EditorWorkspaceToolbar from "./EditorWorkspaceToolbar.vue";

const Wrapper = defineComponent({
  components: { App, EditorWorkspaceToolbar },
  inheritAttrs: false,
  template: `<App><EditorWorkspaceToolbar v-bind="$attrs" /></App>`,
});

async function renderToolbar() {
  await renderComponent(Wrapper, { editorContext: true, pinia: { stubActions: false } });
  return { settings: useSettingsStore(), editorState: useEditorStateStore() };
}

const item = (id: string) => document.querySelector<HTMLElement>(`[data-toolbar-item="${id}"]`);

describe("EditorWorkspaceToolbar", () => {
  test("shows actions of the menu and disables the ones which need a pattern or a selection", async () => {
    await renderToolbar();

    await expect.element(page.getByRole("button", { name: "Create" })).toBeEnabled();
    await expect.element(page.getByRole("button", { name: "Import image" })).toBeEnabled();
    await expect.element(page.getByRole("button", { name: "Export to PDF" })).toBeDisabled();
    await expect.element(page.getByRole("button", { name: "Flip horizontally" })).toBeDisabled();
  });

  test("runs an action and shows the current layout", async () => {
    const { editorState } = await renderToolbar();
    const columns = page.getByRole("button", { name: "Layout: side by side" });

    await expect.element(columns).toHaveAttribute("aria-pressed", "false");
    await columns.click();

    expect(editorState.workspaceLayout).toBe(WorkspaceLayout.Columns);
    await expect.element(columns).toHaveAttribute("aria-pressed", "true");
  });

  test("shows the shortcut in the tooltip on a narrow window", async () => {
    // The default width of the test page is under 1024px, as of an application window on a scaled display.
    expect(window.innerWidth).toBeLessThan(1024);
    await renderToolbar();
    await userEvent.hover(item("file-create")!);

    await expect
      .poll(() => document.querySelector<HTMLElement>('[data-slot="kbds"]')?.checkVisibility() ?? false)
      .toBe(true);
  });

  test("shows every selection tool as a separate button", async () => {
    const { editorState } = await renderToolbar();

    for (const [id, key, tool] of [
      ["tool-selection", "m", tools.SelectRectangle],
      ["tool-select-lasso", "l", tools.SelectLasso],
      ["tool-select-magic-wand", "w", tools.SelectMagicWand],
    ] as const) {
      expect(item(id)!.checkVisibility()).toBe(true);
      expect(item(id)!.querySelector('[aria-haspopup="menu"]')).toBeNull();
      await userEvent.keyboard(key);
      // The very same object, not a reactive proxy: the workspace compares the selected tool with the ones in `tools`.
      await expect.poll(() => editorState.selectedTool === tool).toBe(true);
    }
  });

  test("hides buttons, but keeps shortcuts of hidden tools", async () => {
    const { settings, editorState } = await renderToolbar();

    settings.toolbar.hiddenItems = ["file-create", "tool-eraser"];
    await nextTick();
    expect(item("file-create")).toBeNull();
    expect(item("file-open")).not.toBeNull();
    expect(item("tool-eraser")!.checkVisibility()).toBe(false);

    await userEvent.keyboard("e");
    await expect.poll(() => editorState.selectedTool.name).toBe(tools.Eraser.name);

    settings.toolbar.hiddenItems = [];
    await nextTick();
    expect(item("file-create")).not.toBeNull();
    expect(item("tool-eraser")!.checkVisibility()).toBe(true);
  });
});
