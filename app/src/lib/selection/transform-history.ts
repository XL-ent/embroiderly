import type { SelectionMask } from "./mask.ts";

/** A selection changed together with its crosses by one step of the pattern history. */
interface SelectionTransform {
  before: SelectionMask;
  after: SelectionMask;
  /** The undo depth of the pattern right after the step. */
  depth: number;
}

/**
 * Remembers how flips and rotations changed the selection of a pattern,
 * so undoing or redoing such a step moves the selection back and forth together with the crosses.
 *
 * Steps are recognized by the undo depth of the pattern history.
 */
export class SelectionTransformHistory {
  #undo: SelectionTransform[] = [];
  #redo: SelectionTransform[] = [];

  push(transform: SelectionTransform) {
    this.#undo.push(transform);
    this.#redo = [];
  }

  /** Must be called when the pattern is changed by a new action: undone steps can't be redone anymore. */
  dropRedo() {
    this.#redo = [];
  }

  /**
   * Returns the selection after the pattern history went from one undo depth to another.
   * A selection the user has changed since the step is kept.
   */
  follow(current: SelectionMask | undefined, from: number, to: number) {
    let mask = current;
    // Going back: revert the steps above the new depth.
    const revert = to < from ? this.#undo.filter(({ depth }) => depth > to).reverse() : [];
    for (const transform of revert) {
      this.#undo.pop();
      if (mask === transform.after) mask = transform.before;
      this.#redo.push(transform);
    }
    // Going forward: repeat the steps up to the new depth.
    const repeat = to > from ? this.#redo.filter(({ depth }) => depth <= to).reverse() : [];
    for (const transform of repeat) {
      this.#redo.pop();
      if (mask === transform.before) mask = transform.after;
      this.#undo.push(transform);
    }
    return mask;
  }
}
