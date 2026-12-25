/** The state of the selection of a pattern. */
export interface SelectionState {
  /** The fragment floating over the pattern, if any. */
  floating?: unknown;
}

/** An action which changed the selection, and maybe the pattern too. */
export interface SelectionHistoryEntry<S extends SelectionState> {
  before: S;
  after: S;
  /** The undo depth of the pattern history before the action. */
  from: number;
  /** The undo depth after the action. It's the same if only the selection was changed. */
  to: number;
  /** Whether it can be undone together with the same kind of entry before it (e.g. moves with the arrow keys). */
  mergeable?: boolean;
}

/** How many entries are kept. */
const LIMIT = 100;

/**
 * Remembers how actions changed the selection of a pattern, so undoing and redoing them
 * brings back the selection together with the crosses.
 *
 * The pattern has a history of its own. An entry is matched with it by the undo depth: the last entry made
 * at the current depth is undone first, and if there is none, the last step belongs only to the pattern.
 */
export class SelectionHistory<S extends SelectionState> {
  #undo: SelectionHistoryEntry<S>[] = [];
  #redo: SelectionHistoryEntry<S>[] = [];

  /**
   * The undo depth from which the pattern can't be redone. When an undone move is replaced by another selection change,
   * redoing only its pattern part would remove the lifted crosses without the fragment which has them.
   */
  #redoCeiling = Infinity;

  push(entry: SelectionHistoryEntry<S>) {
    if (entry.from === entry.to) {
      for (const { before, after, from, to } of this.#redo) {
        if (from !== to && (before.floating || after.floating)) this.#redoCeiling = Math.min(this.#redoCeiling, from);
      }
      this.#redo = [];
    } else this.patternChanged();

    const last = this.#undo.at(-1);
    if (entry.mergeable && last?.mergeable && last.to === entry.from && entry.from === entry.to) {
      this.#undo[this.#undo.length - 1] = { ...last, after: entry.after };
      return;
    }
    this.#undo.push(entry);
    this.#trim();
  }

  /** Must be called when the pattern is changed by a new action: undone steps can't be redone anymore. */
  patternChanged() {
    this.#redo = [];
    this.#redoCeiling = Infinity;
  }

  /** Returns the entry to undo at the given undo depth, or `undefined` if the last step belongs only to the pattern. */
  nextUndo(depth: number) {
    return this.#undo[this.#undo.map(({ to }) => to).lastIndexOf(depth)];
  }

  /** Moves the entry returned by `nextUndo` to the redo stack. */
  undone(entry: SelectionHistoryEntry<S>) {
    this.#undo.splice(this.#undo.lastIndexOf(entry));
    this.#redo.push(entry);
  }

  /** Returns the entry to redo at the given undo depth, or `undefined` if the next step belongs only to the pattern. */
  nextRedo(depth: number) {
    const entry = this.#redo.at(-1);
    return entry?.from === depth ? entry : undefined;
  }

  /** Moves the entry returned by `nextRedo` back to the undo stack. */
  redone(entry: SelectionHistoryEntry<S>) {
    this.#redo.pop();
    this.#undo.push(entry);
  }

  /** Whether the next pattern step may be redone without an entry. */
  canRedoPattern(depth: number) {
    return depth < this.#redoCeiling;
  }

  /**
   * Drops the oldest entries over the limit. A floating fragment can't be separated from the step which lifted it,
   * so they are dropped only up to a state without one.
   */
  #trim() {
    if (this.#undo.length <= LIMIT) return;
    const end = this.#undo.findIndex(({ after }) => !after.floating);
    if (end !== -1 && end < this.#undo.length - 1) this.#undo.splice(0, end + 1);
  }
}
