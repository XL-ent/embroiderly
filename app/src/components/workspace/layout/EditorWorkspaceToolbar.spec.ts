import { App } from "@embroiderly/ui";

import { describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { defineComponent, nextTick } from "vue";

import { useToolbarItems } from "~/composables/useToolbarItems.ts";
import { tools } from "~/lib/tools/";
import { useSettingsStore } from "~/settings/";
import { WorkspaceLayout, useEditorStateStore } from "~/stores/";
import { renderComponent } from "~test-utils/render-component.ts";

import EditorWorkspaceToolbar from "./EditorWorkspaceToolbar.vue";

let toolbar: ReturnType<typeof useToolbarItems>;
const Wrapper = defineComponent({
  components: { App, EditorWorkspaceToolbar },
  inheritAttrs: false,
  setup: () => void (toolbar = useToolbarItems()),
  template: `<App><EditorWorkspaceToolbar v-bind="$attrs"><div data-testid="canvas"></div></EditorWorkspaceToolbar></App>`,
});

async function renderToolbar(props = {}) {
  await renderComponent(Wrapper, { props, editorContext: true, pinia: { stubActions: false } });
  return { settings: useSettingsStore(), editorState: useEditorStateStore() };
}

/** A button in its own group, not its copy in the quick access. */
const item = (id: string) =>
  document.querySelector<HTMLElement>(
    `[data-toolbar-group]:not([data-toolbar-group="quick-access"]) [data-toolbar-item="${id}"]`,
  );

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

  test("translates tooltips of tools when the language changes", async () => {
    const { settings } = await renderToolbar({ disabled: false });

    // The saved language is loaded after the toolbar is shown.
    settings.ui.language = "uk";
    try {
      await nextTick();
      // It isn't the selected tool, so its button shows the last used variant.
      await userEvent.hover(item("tool-eraser")!.querySelector("button")!);
      await expect.element(page.getByRole("tooltip")).toHaveTextContent("ГумкаE");
    } finally {
      settings.ui.language = "en";
      await nextTick();
    }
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

  test("saves and restores the arrangement", async () => {
    const { settings } = await renderToolbar();
    const groupOf = (id: string) => item(id)!.closest<HTMLElement>("[data-toolbar-group]")!.dataset["toolbarGroup"];
    expect(toolbar.isDefaultLayout.value).toBe(true);

    toolbar.moveItem("tool-eraser", "stitches", "tool-petite");
    toolbar.moveItemToNewGroup("file-save", { dock: "right", lane: 0, index: 0 }, { "file-save": 5 });
    await nextTick();
    expect(groupOf("tool-eraser")).toBe("stitches");
    expect(groupOf("file-save")).toBe("custom-1");
    expect(settings.toolbar.gaps).toEqual({ "custom-1": 5 });
    expect(toolbar.isDefaultLayout.value).toBe(false);

    toolbar.saveLayout();
    expect(toolbar.isSavedLayout.value).toBe(true);
    toolbar.resetLayout();
    await nextTick();
    expect(groupOf("tool-eraser")).toBe("tools");
    expect(toolbar.isDefaultLayout.value).toBe(true);

    toolbar.restoreLayout();
    await nextTick();
    expect(groupOf("file-save")).toBe("custom-1");
    expect(toolbar.isSavedLayout.value).toBe(true);
    // The last button leaves the group of the user, so the group disappears.
    toolbar.moveItem("file-save", "file");
    await nextTick();
    expect(document.querySelector('[data-toolbar-group="custom-1"]')).toBeNull();
  });

  describe("quick access", () => {
    const quickGroup = () => page.getByRole("group", { name: "Quick access" });
    const quickIds = () =>
      [...quickGroup().element().querySelectorAll<HTMLElement>("[data-toolbar-slot]")].map(
        (el) => el.dataset["toolbarSlot"],
      );

    test("adds and removes any button with its context menu", async () => {
      const { settings } = await renderToolbar();
      expect(quickIds()).toEqual(["tool-full", "tool-eraser", "tool-eyedropper", "tool-bucket", "tool-selection"]);

      await page.getByRole("button", { name: "Create" }).click({ button: "right" });
      await page.getByRole("menuitem", { name: "Add to quick access" }).click();
      expect(settings.toolbar.quickItems.at(-1)).toBe("file-create");
      await expect.poll(() => quickIds().at(-1)).toBe("file-create");

      await quickGroup().getByRole("button", { name: "Create" }).click({ button: "right" });
      await page.getByRole("menuitem", { name: "Remove from quick access" }).click();
      await expect.poll(() => quickIds()).not.toContain("file-create");
    });

    test("shows variants of a tool in its context menu", async () => {
      const { editorState } = await renderToolbar({ disabled: false });

      await userEvent.click(item("tool-half")!.querySelector("button")!, { button: "right" });
      await page.getByRole("menuitem", { name: "Forward" }).click();
      await expect.poll(() => editorState.selectedTool === tools.HalfStitchForward).toBe(true);
    });

    test("steps through its tools only, with the variant used last", async () => {
      const { settings, editorState } = await renderToolbar();
      settings.toolbar.quickItems = ["tool-half", "selection-delete", "tool-eraser"];
      editorState.selectedTool = tools.HalfStitchBackward;
      editorState.selectedTool = tools.Cursor;

      toolbar.stepQuickTool(1);
      expect(editorState.selectedTool === tools.HalfStitchBackward).toBe(true);
      toolbar.stepQuickTool(1);
      expect(editorState.selectedTool === tools.Eraser).toBe(true);
      toolbar.stepQuickTool(1);
      expect(editorState.selectedTool === tools.HalfStitchBackward).toBe(true);
      toolbar.stepQuickTool(-1);
      expect(editorState.selectedTool === tools.Eraser).toBe(true);
    });

    test("shows the tools at the cursor while Shift is held, if enabled", async () => {
      const { settings } = await renderToolbar();
      const strip = () => document.querySelector('[data-testid="quick-access-strip"]');
      const turnWheel = async () => {
        const canvas = document.querySelector("[data-testid='canvas']")!;
        canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, shiftKey: true, bubbles: true }));
        await nextTick();
      };

      await turnWheel();
      expect(strip()).toBeNull();

      await page.getByRole("checkbox", { name: "Show the tools at the cursor" }).click();
      expect(settings.toolbar.quickAccessAtCursor).toBe(true);
      await turnWheel();
      expect(strip()!.children).toHaveLength(5);
      expect(strip()!.querySelectorAll("[data-selected]")).toHaveLength(1);

      window.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift" }));
      await nextTick();
      expect(strip()).toBeNull();
    });
  });
});
