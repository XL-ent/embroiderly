import { describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { renderComponent } from "~test-utils/render-component.ts";

import { normalizePdfOutputSettings } from "../lib/settings/";

import PdfOutputSettings from "./PdfOutputSettings.vue";

async function renderSettings(margins: { marginTop: number; marginLeft: number }) {
  const onUpdate = vi.fn();
  const screen = await renderComponent(PdfOutputSettings, {
    props: {
      modelValue: normalizePdfOutputSettings({ marginRight: 25, marginBottom: 25, ...margins }),
      templateUsesSettings: true,
      "onUpdate:modelValue": onUpdate,
    },
  });
  return { screen, onUpdate };
}

describe("PdfOutputSettings margins", () => {
  test("change together when they are the same", async () => {
    const { screen, onUpdate } = await renderSettings({ marginTop: 25, marginLeft: 25 });

    await expect.element(screen.getByTestId("pdf-margins-lock")).toHaveAttribute("aria-pressed", "true");
    await userEvent.fill(screen.getByRole("spinbutton", { name: "Top" }), "12");
    await userEvent.tab();

    expect(onUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ marginTop: 12, marginRight: 12, marginBottom: 12, marginLeft: 12 }),
    );
  });

  test("change one by one when unlocked", async () => {
    const { screen, onUpdate } = await renderSettings({ marginTop: 25, marginLeft: 25 });

    await screen.getByTestId("pdf-margins-lock").click();
    await userEvent.fill(screen.getByRole("spinbutton", { name: "Top" }), "12");
    await userEvent.tab();

    expect(onUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ marginTop: 12, marginRight: 25, marginBottom: 25, marginLeft: 25 }),
    );
  });

  test("are unlocked at first when they differ", async () => {
    const { screen } = await renderSettings({ marginTop: 10, marginLeft: 25 });
    await expect.element(screen.getByTestId("pdf-margins-lock")).toHaveAttribute("aria-pressed", "false");
  });
});
