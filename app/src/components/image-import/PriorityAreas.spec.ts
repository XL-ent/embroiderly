import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { defineComponent, shallowRef } from "vue";

import { renderComponent } from "~test-utils/render-component.ts";

import PriorityAreas from "./PriorityAreas.vue";
import type { AreaPoint, PriorityArea } from "./state.ts";

/** The image is shown at half its size. */
const IMAGE_SIZE = [400, 200];

async function renderAreas(shape: "rect" | "lasso" | undefined, initial: PriorityArea[] = []) {
  const areas = shallowRef(initial);
  const Wrapper = defineComponent({
    components: { PriorityAreas },
    setup: () => ({ areas, shape, size: IMAGE_SIZE }),
    template: `<div style="position: relative; width: 200px; height: 100px"><PriorityAreas v-model:areas="areas" :image-size="size" :shape="shape" /></div>`,
  });
  await renderComponent(Wrapper);

  const overlay = page.getByTestId("priority-areas").element();
  // Synthetic pointers can't be captured.
  overlay.setPointerCapture = () => {};

  /** Drags the pointer through the points given in screen pixels. */
  function drag(...points: AreaPoint[]) {
    const { left, top } = overlay.getBoundingClientRect();
    const fire = (type: string, [x, y]: AreaPoint) =>
      overlay.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: left + x, clientY: top + y }));
    fire("pointerdown", points[0]!);
    for (const point of points.slice(1)) fire("pointermove", point);
    fire("pointerup", points.at(-1)!);
  }

  return { areas, drag, overlay };
}

describe("PriorityAreas", () => {
  test("selects a rectangle in image pixels", async () => {
    const { areas, drag } = await renderAreas("rect");
    drag([10, 10], [30, 20], [60, 40]);
    expect(areas.value).toEqual([
      [
        [20, 20],
        [120, 20],
        [120, 80],
        [20, 80],
      ],
    ]);
  });

  test("adds a lasso area to the selected ones", async () => {
    const first: PriorityArea = [
      [0, 0],
      [10, 0],
      [0, 10],
    ];
    const { areas, drag } = await renderAreas("lasso", [first]);
    drag([10, 10], [50, 10], [50, 50]);
    expect(areas.value).toEqual([
      first,
      [
        [20, 20],
        [100, 20],
        [100, 100],
      ],
    ]);
  });

  test("keeps the area within the image", async () => {
    const { areas, drag } = await renderAreas("rect");
    drag([150, 50], [500, 500]);
    expect(areas.value[0]![2]).toEqual([400, 200]);
  });

  test("ignores clicks and straight lines", async () => {
    const { areas, drag } = await renderAreas("lasso");
    drag([10, 10], [11, 11], [10, 12]);
    drag([10, 10], [30, 10], [60, 10]);
    expect(areas.value).toEqual([]);
  });

  test("lets the pointer through without a shape", async () => {
    const { overlay } = await renderAreas(undefined);
    expect(getComputedStyle(overlay).pointerEvents).toBe("none");
  });
});
