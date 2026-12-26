/** How a new selection is combined with the current one. */
export enum SelectionCombineMode {
  /** The new selection replaces the current one. */
  Replace = "replace",
  /** The new selection is added to the current one (`Shift`). */
  Add = "add",
  /** The new selection is subtracted from the current one (`Alt`). */
  Subtract = "subtract",
}

export interface CellBounds {
  /** The leftmost selected column. */
  minX: number;
  /** The topmost selected row. */
  minY: number;
  /** The rightmost selected column. */
  maxX: number;
  /** The bottommost selected row. */
  maxY: number;
}

/**
 * A selection of pattern cells.
 *
 * It's a plain bit mask of the pattern size, so it knows nothing about stitches or layers:
 * every selection tool (rectangle, lasso, magic wand) produces a mask, and every selection action consumes it.
 */
export class SelectionMask {
  readonly width: number;
  readonly height: number;
  readonly cells: Uint8Array;

  constructor(width: number, height: number, cells?: Uint8Array) {
    this.width = width;
    this.height = height;
    this.cells = cells ?? new Uint8Array(width * height);
  }

  /** Creates a mask with all cells selected. */
  static all(width: number, height: number) {
    return new SelectionMask(width, height, new Uint8Array(width * height).fill(1));
  }

  /** Creates a mask with the cells of a rectangle (given by two opposite corner cells, inclusive) selected. */
  static rect(width: number, height: number, x0: number, y0: number, x1: number, y1: number) {
    const mask = new SelectionMask(width, height);
    const minX = Math.max(0, Math.min(x0, x1));
    const maxX = Math.min(width - 1, Math.max(x0, x1));
    const minY = Math.max(0, Math.min(y0, y1));
    const maxY = Math.min(height - 1, Math.max(y0, y1));
    for (let y = minY; y <= maxY; y++) mask.cells.fill(1, y * width + minX, y * width + maxX + 1);
    return mask;
  }

  /**
   * Creates a mask with the cells whose centers are inside a polygon (in pattern coordinates) selected.
   * Uses the even-odd rule, so a self-intersecting lasso works like in graphic editors.
   */
  static polygon(width: number, height: number, points: { x: number; y: number }[]) {
    return SelectionMask.polygons(width, height, [points]);
  }

  /** The same as `polygon`, but for a shape which consists of several polygons. */
  static polygons(width: number, height: number, polygons: { x: number; y: number }[][]) {
    const mask = new SelectionMask(width, height);

    for (let y = 0; y < height; y++) {
      const cy = y + 0.5;
      // The x coordinates where the polygon edges cross the horizontal line through the cell centers.
      const crossings: number[] = [];
      for (const points of polygons) {
        if (points.length < 3) continue;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const a = points[i]!;
          const b = points[j]!;
          if (a.y > cy !== b.y > cy) crossings.push(a.x + ((cy - a.y) / (b.y - a.y)) * (b.x - a.x));
        }
      }
      crossings.sort((a, b) => a - b);
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        // The cells whose centers (x + 0.5) are within [left, right).
        const from = Math.max(0, Math.ceil(crossings[k]! - 0.5));
        const to = Math.min(width - 1, Math.ceil(crossings[k + 1]! - 0.5) - 1);
        if (from <= to) mask.cells.fill(1, y * width + from, y * width + to + 1);
      }
    }
    return mask;
  }

  has(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return this.cells[y * this.width + x] === 1;
  }

  get isEmpty() {
    return !this.cells.includes(1);
  }

  /** Returns the number of selected cells. */
  get size() {
    let size = 0;
    for (const cell of this.cells) size += cell;
    return size;
  }

  /** Returns the bounds of the selected cells or `undefined` if nothing is selected. */
  get bounds(): CellBounds | undefined {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.cells[y * this.width + x] !== 1) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    return minX === Infinity ? undefined : { minX, minY, maxX, maxY };
  }

  /** Returns a new mask with the inverted selection. */
  invert() {
    return new SelectionMask(
      this.width,
      this.height,
      this.cells.map((cell) => 1 - cell),
    );
  }

  /** Returns a new mask with the cells next to the selected ones (by sides) selected too. */
  grow() {
    const mask = new SelectionMask(this.width, this.height);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const selected =
          this.has(x, y) || this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1);
        if (selected) mask.cells[y * this.width + x] = 1;
      }
    }
    return mask;
  }

  /** Returns a new mask without the cells on the border of the selection. The edge of the pattern isn't a border. */
  shrink() {
    return this.invert().grow().invert();
  }

  /** Returns a new mask which combines this one with another one of the same size. */
  combine(other: SelectionMask, mode: SelectionCombineMode) {
    if (mode === SelectionCombineMode.Replace) return other;
    const cells = this.cells.map((cell, i) =>
      mode === SelectionCombineMode.Add ? cell | other.cells[i]! : cell & (1 - other.cells[i]!),
    );
    return new SelectionMask(this.width, this.height, cells);
  }

  /** Returns a new mask mirrored within the selection bounds. */
  flip(direction: "horizontal" | "vertical") {
    const bounds = this.bounds;
    const mask = new SelectionMask(this.width, this.height);
    if (!bounds) return mask;
    for (let y = bounds.minY; y <= bounds.maxY; y++) {
      for (let x = bounds.minX; x <= bounds.maxX; x++) {
        if (!this.has(x, y)) continue;
        const [fx, fy] = flipCell(x, y, bounds, direction);
        mask.cells[fy * this.width + fx] = 1;
      }
    }
    return mask;
  }

  /** Returns the runs of adjacent selected cells in every row as rectangles, to pass to `polygons`. */
  rows() {
    const rows: { x: number; y: number }[][] = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (!this.has(x, y)) continue;
        const from = x;
        while (this.has(x + 1, y)) x++;
        rows.push([
          { x: from, y },
          { x: x + 1, y },
          { x: x + 1, y: y + 1 },
          { x: from, y: y + 1 },
        ]);
      }
    }
    return rows;
  }

  /**
   * Returns the outline of the selection as unit segments between selected and not selected cells.
   * Each segment is `[x1, y1, x2, y2]` in pattern coordinates.
   */
  outline() {
    const segments: [number, number, number, number][] = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (!this.has(x, y)) continue;
        if (!this.has(x, y - 1)) segments.push([x, y, x + 1, y]);
        if (!this.has(x, y + 1)) segments.push([x, y + 1, x + 1, y + 1]);
        if (!this.has(x - 1, y)) segments.push([x, y, x, y + 1]);
        if (!this.has(x + 1, y)) segments.push([x + 1, y, x + 1, y + 1]);
      }
    }
    return segments;
  }
}

/** Mirrors a cell within the bounds. */
export function flipCell(
  x: number,
  y: number,
  bounds: CellBounds,
  direction: "horizontal" | "vertical",
): [number, number] {
  return direction === "horizontal" ? [bounds.minX + bounds.maxX - x, y] : [x, bounds.minY + bounds.maxY - y];
}

/** Returns a new mask with the selection moved by the given number of cells (cells moved outside are dropped). */
export function shiftMask(mask: SelectionMask, dx: number, dy: number) {
  const result = new SelectionMask(mask.width, mask.height);
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      if (!mask.has(x, y)) continue;
      const [nx, ny] = [x + dx, y + dy];
      if (nx >= 0 && ny >= 0 && nx < mask.width && ny < mask.height) result.cells[ny * mask.width + nx] = 1;
    }
  }
  return result;
}

/**
 * Returns how a cell moves when the selection is rotated by 90° clockwise around the center of its bounds.
 * The rotated bounds are shifted to stay within the pattern if they fit.
 */
export function rotationTransform(bounds: CellBounds, patternWidth: number, patternHeight: number) {
  const w = bounds.maxX - bounds.minX + 1;
  const h = bounds.maxY - bounds.minY + 1;
  // The rotated bounds are h×w, centered on the same point.
  let minX = bounds.minX + Math.floor((w - h) / 2);
  let minY = bounds.minY + Math.floor((h - w) / 2);
  minX = Math.max(0, Math.min(minX, patternWidth - h));
  minY = Math.max(0, Math.min(minY, patternHeight - w));
  return (x: number, y: number): [number, number] => [minX + (h - 1 - (y - bounds.minY)), minY + (x - bounds.minX)];
}

/** Returns a new mask rotated by 90° clockwise (see `rotationTransform`). */
export function rotateMask(mask: SelectionMask) {
  const result = new SelectionMask(mask.width, mask.height);
  const bounds = mask.bounds;
  if (!bounds) return result;
  const transform = rotationTransform(bounds, mask.width, mask.height);
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      if (!mask.has(x, y)) continue;
      const [nx, ny] = transform(x, y);
      if (nx >= 0 && ny >= 0 && nx < mask.width && ny < mask.height) result.cells[ny * mask.width + nx] = 1;
    }
  }
  return result;
}
