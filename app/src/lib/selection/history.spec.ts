import { describe, expect, test } from "vitest";

import { SelectionHistory } from "./history.ts";
import type { SelectionHistoryEntry } from "./history.ts";

interface State {
  name: string;
  floating?: boolean;
}
const [a, b, c]: State[] = [{ name: "a" }, { name: "b" }, { name: "c" }];
const floating: State = { name: "floating", floating: true };

function create(...entries: SelectionHistoryEntry<State>[]) {
  const history = new SelectionHistory<State>();
  for (const entry of entries) history.push(entry);
  return history;
}

function undo(history: SelectionHistory<State>, depth: number) {
  const entry = history.nextUndo(depth);
  if (entry) history.undone(entry);
  return entry?.before;
}

function redo(history: SelectionHistory<State>, depth: number) {
  const entry = history.nextRedo(depth);
  if (entry) history.redone(entry);
  return entry?.after;
}

describe("SelectionHistory", () => {
  test("undoes selection and pattern changes in their order", () => {
    const history = create({ before: a!, after: b!, from: 0, to: 0 }, { before: b!, after: c!, from: 0, to: 1 });

    // A pattern step made after them.
    expect(undo(history, 2)).toBeUndefined();
    expect(undo(history, 1)).toBe(b);
    expect(undo(history, 0)).toBe(a);
    expect(undo(history, 0)).toBeUndefined();

    expect(redo(history, 0)).toBe(b);
    expect(redo(history, 0)).toBe(c);
    expect(redo(history, 1)).toBeUndefined();
    expect(history.canRedoPattern(1)).toBe(true);
  });

  test("merges a row of small moves", () => {
    const history = create(
      { before: a!, after: b!, from: 0, to: 1, mergeable: true },
      { before: b!, after: c!, from: 1, to: 1, mergeable: true },
    );

    expect(undo(history, 1)).toBe(a);
    expect(redo(history, 0)).toBe(c);
  });

  test("a new pattern change drops undone entries", () => {
    const history = create({ before: a!, after: b!, from: 0, to: 1 });
    undo(history, 1);
    history.patternChanged();

    expect(redo(history, 0)).toBeUndefined();
  });

  test("doesn't redo the pattern part of a move without its fragment", () => {
    const history = create({ before: a!, after: floating, from: 1, to: 2 });
    undo(history, 2);
    history.push({ before: a!, after: c!, from: 1, to: 1 });

    expect(redo(history, 1)).toBeUndefined();
    expect(history.canRedoPattern(0)).toBe(true);
    expect(history.canRedoPattern(1)).toBe(false);

    history.patternChanged();
    expect(history.canRedoPattern(1)).toBe(true);
  });

  test("never drops the step which lifted the floating fragment", () => {
    const history = create({ before: a!, after: floating, from: 0, to: 1 });
    for (let i = 0; i < 200; i++) history.push({ before: floating, after: floating, from: 1, to: 1 });
    for (let i = 0; i < 200; i++) expect(undo(history, 1)).toBe(floating);

    expect(undo(history, 1)).toBe(a);
  });
});
