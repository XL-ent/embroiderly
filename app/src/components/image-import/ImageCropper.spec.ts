import type { CropOptions } from "@embroiderly/image-import";

import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { defineComponent, ref } from "vue";

import { renderComponent } from "~test-utils/render-component.ts";

import ImageCropper from "./ImageCropper.vue";

/** The image is shown 1:1, so screen pixels are image pixels. */
const WIDTH = 200;
const HEIGHT = 100;

async function renderCropper(initial: CropOptions) {
  const crop = ref(initial);
  const Wrapper = defineComponent({
    components: { ImageCropper },
    setup: () => ({ crop, size: [WIDTH, HEIGHT] }),
    template: `<div style="width: ${WIDTH}px; height: ${HEIGHT}px"><ImageCropper v-model:crop="crop" src="data:," :image-size="size" /></div>`,
  });
  await renderComponent(Wrapper);

  const area = page.getByTestId("crop-area");
  await expect.poll(() => area.element().getBoundingClientRect().width).toBe(initial.width);
  const frame = area.element().parentElement!;
  // Synthetic pointers can't be captured.
  frame.setPointerCapture = () => {};
  frame.releasePointerCapture = () => {};

  function drag(from: [number, number], to: [number, number]) {
    const { left, top } = frame.getBoundingClientRect();
    const fire = (target: Element, type: string, [x, y]: [number, number]) =>
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: left + x, clientY: top + y }));
    fire(area.element(), "pointerdown", from);
    fire(frame, "pointermove", to);
    fire(frame, "pointerup", to);
  }

  return { crop, drag };
}

const WHOLE: CropOptions = { x: 0, y: 0, width: WIDTH, height: HEIGHT };

describe("ImageCropper", () => {
  test("selects a new area by dragging over the whole image", async () => {
    const { crop, drag } = await renderCropper(WHOLE);
    drag([20, 10], [120, 60]);
    expect(crop.value).toEqual({ x: 20, y: 10, width: 100, height: 50 });
  });

  test("doesn't crop on a click", async () => {
    const { crop, drag } = await renderCropper(WHOLE);
    drag([20, 10], [22, 11]);
    expect(crop.value).toEqual(WHOLE);
  });

  test("moves the selected area by dragging it", async () => {
    const { crop, drag } = await renderCropper({ x: 20, y: 10, width: 100, height: 50 });
    drag([50, 30], [60, 45]);
    expect(crop.value).toEqual({ x: 30, y: 25, width: 100, height: 50 });
  });
});
