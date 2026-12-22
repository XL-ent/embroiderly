import { computed, ref, toValue, watch } from "vue";
import type { MaybeRefOrGetter } from "vue";

/** How much of the header always stays inside the window, so that the dialog can be moved back. */
const VISIBLE_HEADER_SIZE = 48;

/**
 * Moves a dialog by its header.
 * The dialog gets the offset from its usual position as the `--dialog-x` and `--dialog-y` CSS variables.
 */
export function useDialogDragging(options: { open: MaybeRefOrGetter<boolean>; enabled?: MaybeRefOrGetter<boolean> }) {
  const offset = ref({ x: 0, y: 0 });
  watch(
    () => toValue(options.open),
    (open) => {
      if (open) offset.value = { x: 0, y: 0 };
    },
  );

  const dragStyle = computed(() => ({ "--dialog-x": `${offset.value.x}px`, "--dialog-y": `${offset.value.y}px` }));

  /** The `pointerdown` handler of the header. */
  function startDragging(event: PointerEvent) {
    if (!(toValue(options.enabled) ?? true) || event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button, a, input")) return;

    const header = event.currentTarget as HTMLElement;
    const { left, right, top } = header.getBoundingClientRect();
    const origin = { ...offset.value };
    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

    const onMove = (e: PointerEvent) => {
      const dx = clamp(e.clientX - event.clientX, VISIBLE_HEADER_SIZE - right, innerWidth - VISIBLE_HEADER_SIZE - left);
      const dy = clamp(e.clientY - event.clientY, -top, innerHeight - VISIBLE_HEADER_SIZE - top);
      offset.value = { x: origin.x + dx, y: origin.y + dy };
    };
    const onEnd = () => {
      header.removeEventListener("pointermove", onMove);
      header.removeEventListener("lostpointercapture", onEnd);
    };

    header.setPointerCapture(event.pointerId);
    header.addEventListener("pointermove", onMove);
    header.addEventListener("lostpointercapture", onEnd);
  }

  return { dragStyle, startDragging };
}
