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

/**
 * Makes a stored layout valid: drops unknown and repeated groups and empty lanes,
 * and puts the groups missing from it (e.g. added in a new version) at the end of the lane they are in by default.
 */
export function normalizeToolbarLayout(stored?: Partial<ToolbarLayout>): ToolbarLayout {
  const missing = new Set(TOOLBAR_DOCKS.flatMap((dock) => DEFAULT_TOOLBAR_LAYOUT[dock].flat()));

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
