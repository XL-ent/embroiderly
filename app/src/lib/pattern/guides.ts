import { b } from "@zorsh/zorsh";

/** Vertical guides are placed on the horizontal (top) ruler, horizontal guides on the vertical (left) one. */
export type GuideAxis = "vertical" | "horizontal";

/** Guides snap to the middle of a cell only when cells are large enough (in pixels) to aim at it. */
const MIN_CELL_SIZE_FOR_HALVES = 12;
/** How far (in cells) from the fabric a guide can be dragged before it is removed. */
const OUTSIDE_TOLERANCE = 1;

/**
 * Guide lines placed by the user over the canvas, e.g., to mark the axes of symmetry.
 * Positions are measured in cells from the top left corner of the fabric (a half means the middle of a cell).
 * Guides outside the fabric are kept, but not shown.
 */
export class Guides {
  readonly vertical: readonly number[];
  readonly horizontal: readonly number[];

  constructor(data?: { vertical?: readonly number[]; horizontal?: readonly number[] }) {
    this.vertical = data?.vertical ?? [];
    this.horizontal = data?.horizontal ?? [];
  }

  static readonly schema = b.struct({
    vertical: b.vec(b.f32()),
    horizontal: b.vec(b.f32()),
  });

  static deserialize(data: Uint8Array) {
    return new Guides(Guides.schema.deserialize(data));
  }

  static serialize({ vertical, horizontal }: Guides) {
    return Guides.schema.serialize({ vertical: [...vertical], horizontal: [...horizontal] });
  }

  get isEmpty() {
    return this.vertical.length === 0 && this.horizontal.length === 0;
  }

  /**
   * Returns the position of the guide closest to the given one, if any is near enough.
   * @param tolerance The largest distance to the guide, in cells.
   */
  find(axis: GuideAxis, position: number, tolerance: number) {
    let closest: number | undefined;
    for (const guide of this[axis]) {
      const distance = Math.abs(guide - position);
      if (distance <= tolerance && (closest === undefined || distance < Math.abs(closest - position))) closest = guide;
    }
    return closest;
  }

  /**
   * Returns a copy with a guide moved.
   * @param from The current position, or `undefined` to add a guide.
   * @param to The new position, or `undefined` to remove the guide.
   */
  move(axis: GuideAxis, from: number | undefined, to: number | undefined) {
    const positions = new Set(this[axis]);
    if (from !== undefined) positions.delete(from);
    if (to !== undefined) positions.add(to);
    return new Guides({ ...this, [axis]: [...positions].sort((a, b) => a - b) });
  }
}

/**
 * Snaps a position on a ruler to the closest grid line or, when zoomed in enough, to the middle of a cell.
 * @param length The number of cells along the ruler.
 * @param cellSize The current size of a cell on the screen, in pixels.
 * @returns The snapped position, or `undefined` if it is outside the fabric.
 */
export function snapGuide(position: number, length: number, cellSize: number) {
  if (position < -OUTSIDE_TOLERANCE || position > length + OUTSIDE_TOLERANCE) return undefined;
  const cell = Math.floor(position);
  const isMiddle = cellSize >= MIN_CELL_SIZE_FOR_HALVES && Math.abs(position - cell - 0.5) < 0.2;
  const snapped = isMiddle ? cell + 0.5 : Math.round(position);
  return Math.min(Math.max(snapped, 0), length);
}
