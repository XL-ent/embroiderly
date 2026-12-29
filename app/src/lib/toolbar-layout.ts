/** Edges of the canvas where toolbar groups can be placed. */
export const TOOLBAR_DOCKS = ["top", "left", "right", "bottom"] as const;
export type ToolbarDock = (typeof TOOLBAR_DOCKS)[number];

/** IDs of groups in every lane of every dock. A lane is a column of a side dock or a row of the top and bottom ones. */
export type ToolbarLayout = Record<ToolbarDock, string[][]>;

export interface ToolbarPosition {
  dock: ToolbarDock;
  /** The index of the lane. An index after the last lane makes a new lane. */
  lane: number;
  /** The index in the lane, not counting the moved group itself. */
  index: number;
}

/** The group with the buttons chosen by the user. Its tools are switched with `Shift` + wheel. */
export const QUICK_ACCESS_GROUP = "quick-access";

export const DEFAULT_QUICK_ACCESS_ITEMS: readonly string[] = Object.freeze([
  "tool-full",
  "tool-eraser",
  "tool-eyedropper",
  "tool-bucket",
  "tool-selection",
]);

/** The left dock is split so that both columns are about the same height. */
export const DEFAULT_TOOLBAR_LAYOUT: Readonly<ToolbarLayout> = Object.freeze({
  top: [[QUICK_ACCESS_GROUP]],
  left: [
    ["stitches", "tools", "file"],
    ["pattern", "selection", "window"],
  ],
  right: [],
  bottom: [],
});

/** IDs of buttons in every group, in the order they are shown. */
export type ToolbarGroupItems = Record<string, string[]>;

/** The arrangement of the toolbar which the user can save and restore. */
export interface ToolbarArrangement {
  layout: ToolbarLayout;
  /** Buttons of the groups. Empty until the user moves a button. */
  items: ToolbarGroupItems;
  /** Empty space before the groups in their lanes, in `rem`. */
  gaps: Record<string, number>;
  quickItems: string[];
}

const CUSTOM_GROUP_PREFIX = "custom-";

/** Returns the number of a group made by the user, or `undefined` for a built-in one. */
export function customGroupNumber(id: string) {
  return id.startsWith(CUSTOM_GROUP_PREFIX) ? Number(id.slice(CUSTOM_GROUP_PREFIX.length)) : undefined;
}

/** Returns an ID for a new group of the user. */
export function newCustomGroupId(items: ToolbarGroupItems) {
  let number = 1;
  while (`${CUSTOM_GROUP_PREFIX}${number}` in items) number++;
  return `${CUSTOM_GROUP_PREFIX}${number}`;
}

/**
 * Makes stored buttons of groups valid: drops unknown and repeated buttons and empty groups of the user,
 * and puts the buttons missing from it (e.g. added in a new version) in their default groups.
 */
export function normalizeToolbarItems(stored: ToolbarGroupItems, defaults: ToolbarGroupItems): ToolbarGroupItems {
  const missing = new Set(Object.values(defaults).flat());
  const items: ToolbarGroupItems = {};

  const customIds = Object.keys(stored).filter((id) => customGroupNumber(id) !== undefined);
  for (const id of [...Object.keys(defaults), ...customIds]) {
    const ids = (stored[id] ?? []).filter((item) => missing.delete(item));
    if (ids.length || id in defaults) items[id] = ids;
  }

  for (const [group, ids] of Object.entries(defaults)) {
    ids.forEach((id, index) => {
      if (!missing.has(id)) return;
      const target = items[group]!;
      // If the previous button isn't in the group, the index is 0.
      target.splice(target.indexOf(ids[index - 1] ?? "") + 1, 0, id);
    });
  }

  return items;
}

/** Returns the buttons with the one moved to the group: before the given button or to the end. */
export function moveToolbarItem(
  items: ToolbarGroupItems,
  id: string,
  group: string,
  before?: string,
): ToolbarGroupItems {
  const moved = Object.fromEntries(
    Object.entries(items).map(([key, ids]) => [key, ids.filter((item) => item !== id)] as const),
  );
  moved[group] = insertBefore(moved[group] ?? [], id, before);
  return moved;
}

/** Returns the list with the ID placed before the given one or at the end. */
export function insertBefore(ids: readonly string[], id: string, before?: string): string[] {
  const list = ids.filter((item) => item !== id);
  const index = before === undefined ? -1 : list.indexOf(before);
  list.splice(index === -1 ? list.length : index, 0, id);
  return list;
}

/** A group in a lane. The start is counted from the start of the lane. All sizes are in `rem`. */
export interface PlacedGroup {
  id: string;
  start: number;
  size: number;
}

/** The smallest distance between groups, in `rem`. */
export const MIN_GROUP_GAP = 0.25;
/** A group dropped this close to the previous one is put right after it. */
const SNAP_DISTANCE = 0.5;

/**
 * Puts the group in the lane where it was dropped. Other groups stay where they are, unless they must give way.
 * Returns the resulting groups in their order.
 */
export function placeToolbarGroup(others: PlacedGroup[], group: PlacedGroup, laneSize: number): PlacedGroup[] {
  const start = Math.max(0, Math.min(group.start, laneSize - group.size));
  const center = start + group.size / 2;
  const index = others.filter((other) => other.start + other.size / 2 < center).length;

  const placed: PlacedGroup[] = [];
  let min = 0;
  for (const item of [...others.slice(0, index), { ...group, start }, ...others.slice(index)]) {
    const snapped = item.id === group.id && item.start - min < SNAP_DISTANCE;
    const newStart = snapped ? min : Math.max(item.start, min);
    placed.push({ ...item, start: newStart });
    min = newStart + item.size + MIN_GROUP_GAP;
  }
  return placed;
}

/** Returns the empty space before every group, not counting the smallest distance between them. */
export function toolbarGaps(groups: PlacedGroup[]): Record<string, number> {
  let min = 0;
  return Object.fromEntries(
    groups.map(({ id, start, size }) => {
      const gap = Math.max(0, start - min);
      min = start + size + MIN_GROUP_GAP;
      return [id, gap];
    }),
  );
}

/**
 * Makes a stored layout valid: drops unknown and repeated groups and empty lanes,
 * and puts the groups missing from it (e.g. added in a new version) at the end of the lane they are in by default.
 */
export function normalizeToolbarLayout(
  stored?: Partial<ToolbarLayout>,
  customGroups: readonly string[] = [],
): ToolbarLayout {
  const missing = new Set([...TOOLBAR_DOCKS.flatMap((dock) => DEFAULT_TOOLBAR_LAYOUT[dock].flat()), ...customGroups]);

  const layout = mapDocks((dock) =>
    (stored?.[dock] ?? []).map((lane) => lane.filter((id) => missing.delete(id))).filter((lane) => lane.length),
  );

  for (const dock of TOOLBAR_DOCKS) {
    DEFAULT_TOOLBAR_LAYOUT[dock].forEach((lane, index) => {
      const ids = lane.filter((id) => missing.has(id));
      if (!ids.length) return;
      const target = layout[dock][index];
      if (target) target.push(...ids);
      else layout[dock].push(ids);
    });
  }

  // It must not happen, but buttons of the user's group must not be lost.
  const lost = customGroups.filter((id) => missing.has(id));
  if (lost.length) layout.top.push(lost);

  return layout;
}

/** Returns the layout with the group moved to the given position. */
export function moveToolbarGroup(layout: ToolbarLayout, id: string, to: ToolbarPosition): ToolbarLayout {
  const moved = mapDocks((dock) => layout[dock].map((lane) => lane.filter((group) => group !== id)));
  const lanes = moved[to.dock];
  const lane = lanes[to.lane];
  if (lane) lane.splice(to.index, 0, id);
  else lanes.push([id]);

  // Lanes are dropped after the insertion, so the target index isn't shifted by a lane that has become empty.
  return mapDocks((dock) => moved[dock].filter((lane) => lane.length));
}

function mapDocks(fn: (dock: ToolbarDock) => string[][]): ToolbarLayout {
  return { top: fn("top"), left: fn("left"), right: fn("right"), bottom: fn("bottom") };
}
