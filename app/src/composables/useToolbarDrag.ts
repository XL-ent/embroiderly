import { useRemToPx } from "@embroiderly/ui";

import { computed, shallowRef } from "vue";

import { placeToolbarGroup, toolbarGaps } from "~/lib/toolbar-layout.ts";
import type { PlacedGroup, ToolbarDock, ToolbarPosition } from "~/lib/toolbar-layout.ts";

import { useToolbarItems } from "./useToolbarItems.ts";
import type { ToolbarGroup } from "./useToolbarItems.ts";

/** The place where the dragged group will be put. */
export interface ToolbarDropTarget {
  position: ToolbarPosition;
  /** The changed empty space before groups, in `rem`. */
  gaps: Record<string, number>;
  /** The area which the group will take, in pixels. */
  area: { left: number; top: number; width: number; height: number };
}

interface DraggedGroup {
  /** The ID of the group, or of the button from which a new group is made. */
  id: string;
  /** The element of the group. It's omitted for a new group. */
  element?: HTMLElement;
  /** The size along the lane, in pixels. */
  length: number;
  /** The distance from the start of the group to the pointer, in pixels. */
  grab: number;
}

/** The pointer must be moved this far (in pixels) to start dragging. */
const DRAG_TOLERANCE = 3;

// There is only one toolbar in the window, so the state is shared between its docks and groups.
/** What is being dragged. A button of the quick access group is a copy, so it can't make a new group. */
const dragged = shallowRef<"group" | "item" | "quick-item">();
const target = shallowRef<ToolbarDropTarget>();
let stopItemDrag: AbortController | undefined;

/** Whether the group is shown. Empty groups are shown while a button is dragged, so it can be dropped there. */
export function isToolbarGroupVisible(group: ToolbarGroup) {
  if (group.hidden) return false;
  if (!group.items.length) return dragged.value === "item";
  return group.items.some((item) => !item.hidden);
}

/** Dragging of toolbar groups and of buttons outside of groups. */
export function useToolbarDrag() {
  const { docks, moveGroup } = useToolbarItems();
  const { remToPx } = useRemToPx();

  /** The style of the area where the dragged group will be put. */
  const preview = computed(() => {
    if (!target.value || dragged.value === "quick-item") return undefined;
    const { left, top, width, height } = target.value.area;
    return { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` };
  });

  /** Finds the lane (or the drop zone for a new one) under the pointer and the place of the group in it. */
  function findTarget(point: { x: number; y: number }, group: DraggedGroup): ToolbarDropTarget | undefined {
    const lane = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>("[data-lane]");
    if (!lane) return undefined;

    const dock = lane.dataset["dock"] as ToolbarDock;
    const laneIndex = Number(lane.dataset["lane"]);
    const isNewLane = "dropZone" in lane.dataset;
    const horizontal = dock === "top" || dock === "bottom";
    const rem = remToPx(1);

    // A new lane takes the whole side of the dock, not only its drop zone.
    const laneRect = lane.getBoundingClientRect();
    const dockRect = document.querySelector(`[data-toolbar-dock="${dock}"]`)!.getBoundingClientRect();
    const [origin, laneSize] = isNewLane
      ? horizontal
        ? [dockRect.left + rem / 4, dockRect.width - rem / 2]
        : [dockRect.top + rem / 4, dockRect.height - rem / 2]
      : horizontal
        ? [laneRect.left, laneRect.width]
        : [laneRect.top, laneRect.height];

    const others = isNewLane ? [] : measureLane(lane, rem).filter(({ id }) => id !== group.id);
    const start = (horizontal ? point.x : point.y) - group.grab - origin;
    const placed = placeToolbarGroup(
      others,
      { id: group.id, start: start / rem, size: group.length / rem },
      laneSize / rem,
    );
    const index = placed.findIndex(({ id }) => id === group.id);
    const next = placed[index + 1]?.id;

    // Hidden groups are also in the lane.
    const ids = (docks.value[dock][laneIndex] ?? []).map(({ id }) => id).filter((id) => id !== group.id);

    const areaStart = origin + placed[index]!.start * rem;
    return {
      position: { dock, lane: laneIndex, index: next === undefined ? ids.length : ids.indexOf(next) },
      gaps: { ...changedGaps(group, lane, placed, rem), [group.id]: toolbarGaps(placed)[group.id]! },
      area: horizontal
        ? { left: areaStart, top: laneRect.top, width: group.length, height: laneRect.height }
        : { left: laneRect.left, top: areaStart, width: laneRect.width, height: group.length },
    };
  }

  /** Starts dragging the group by its handle, once the pointer is moved. */
  function startGroupDrag(event: PointerEvent, id: string) {
    const element = (event.currentTarget as HTMLElement).closest<HTMLElement>("[data-toolbar-group]");
    if (!element || event.button !== 0 || dragged.value) return;
    event.preventDefault();

    const rect = element.getBoundingClientRect();
    const horizontal = !!element.closest('[data-toolbar-dock="top"], [data-toolbar-dock="bottom"]');
    const group: DraggedGroup = {
      id,
      element,
      length: horizontal ? rect.width : rect.height,
      grab: horizontal ? event.clientX - rect.left : event.clientY - rect.top,
    };

    let ghost: HTMLElement | undefined;
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };

    function move(e: PointerEvent) {
      if (e.pointerId !== event.pointerId) return;
      const [dx, dy] = [e.clientX - event.clientX, e.clientY - event.clientY];
      if (!ghost) {
        if (Math.hypot(dx, dy) < DRAG_TOLERANCE) return;
        dragged.value = "group";
        // Docks clip their content, so a copy of the group follows the pointer.
        ghost = element!.cloneNode(true) as HTMLElement;
        delete ghost.dataset["toolbarGroup"];
        Object.assign(ghost.style, {
          position: "fixed",
          left: `${rect.left}px`,
          top: `${rect.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          zIndex: "30",
          opacity: "0.8",
          pointerEvents: "none",
        });
        document.body.append(ghost);
        element!.style.opacity = "0.3";
      }
      ghost.style.transform = `translate(${dx}px, ${dy}px)`;
      target.value = findTarget({ x: e.clientX, y: e.clientY }, group);
    }

    function finish(drop: boolean) {
      controller.abort();
      const to = target.value;
      if (ghost) {
        ghost.remove();
        element!.style.opacity = "";
        dragged.value = undefined;
        target.value = undefined;
      }
      if (drop && to) moveGroup(id, to.position, to.gaps);
    }

    window.addEventListener("pointermove", move, options);
    window.addEventListener("pointerup", (e) => e.pointerId === event.pointerId && finish(true), options);
    window.addEventListener("pointercancel", (e) => e.pointerId === event.pointerId && finish(false), options);
    window.addEventListener("blur", () => finish(false), { signal: controller.signal });
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        finish(false);
      },
      options,
    );
  }

  /** Starts looking for the place of a new group while a button is dragged outside of groups. */
  function startItemDrag(item: HTMLElement, isQuickItem: boolean) {
    const rem = remToPx(1);
    const { width, height } = item.getBoundingClientRect();
    // The handle and the distance from it to the button.
    const handle = 0.75 * rem;
    const size = Math.max(width, height);
    const group: DraggedGroup = {
      id: item.dataset["toolbarSlot"]!,
      length: handle + size,
      grab: handle + size / 2,
    };

    dragged.value = isQuickItem ? "quick-item" : "item";
    stopItemDrag = new AbortController();
    window.addEventListener(
      "pointermove",
      ({ clientX: x, clientY: y }) => {
        const isOverGroup = !!document.elementFromPoint(x, y)?.closest("[data-toolbar-group]");
        target.value = isOverGroup ? undefined : findTarget({ x, y }, group);
      },
      { capture: true, signal: stopItemDrag.signal },
    );
  }

  /** Returns the place of a new group if the button was dropped outside of groups. */
  function endItemDrag() {
    stopItemDrag?.abort();
    const to = target.value;
    dragged.value = undefined;
    target.value = undefined;
    return to;
  }

  return { dragged, target, preview, startGroupDrag, startItemDrag, endItemDrag };
}

/** Returns the shown groups of the lane in `rem`. */
function measureLane(lane: HTMLElement, rem: number): PlacedGroup[] {
  const horizontal = lane.dataset["dock"] === "top" || lane.dataset["dock"] === "bottom";
  const laneRect = lane.getBoundingClientRect();
  return [...lane.querySelectorAll<HTMLElement>("[data-toolbar-group]")]
    .filter((element) => element.getClientRects().length > 0)
    .map((element) => {
      const rect = element.getBoundingClientRect();
      const [start, size] = horizontal
        ? [rect.left - laneRect.left, rect.width]
        : [rect.top - laneRect.top, rect.height];
      return { id: element.dataset["toolbarGroup"]!, start: start / rem, size: size / rem };
    });
}

/** Returns the gaps which keep other groups at their places after the group is moved. */
function changedGaps(group: DraggedGroup, lane: HTMLElement, placed: PlacedGroup[], rem: number) {
  const source = group.element?.closest<HTMLElement>("[data-lane]");
  const changed: Record<string, number> = {};

  function compare(before: PlacedGroup[], after: PlacedGroup[]) {
    const oldGaps = toolbarGaps(before);
    for (const [id, gap] of Object.entries(toolbarGaps(after))) {
      // Untouched gaps are kept as stored: they may be shrunk now, because the window is small.
      if (Math.abs(gap - (oldGaps[id] ?? 0)) * rem >= 1) changed[id] = gap;
    }
  }

  if (!("dropZone" in lane.dataset)) compare(measureLane(lane, rem), placed);
  if (source && source !== lane) {
    const before = measureLane(source, rem);
    compare(
      before,
      before.filter(({ id }) => id !== group.id),
    );
  }
  return changed;
}
