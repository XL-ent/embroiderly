import { describe, expect, test } from "vitest";

import { SelectionMask } from "./mask.ts";
import { SelectionTransformHistory } from "./transform-history.ts";

const mask = () => new SelectionMask(4, 4);

describe("SelectionTransformHistory", () => {
  test("moves the selection back and forth with the pattern", () => {
    const [a, b, c] = [mask(), mask(), mask()];
    const history = new SelectionTransformHistory();
    for (const transform of [
      { before: a, after: b, depth: 3 },
      { before: b, after: c, depth: 4 },
    ]) {
      history.push(transform);
    }

    expect(history.follow(c, 4, 3)).toBe(b);
    expect(history.follow(b, 3, 2)).toBe(a);
    expect(history.follow(a, 2, 3)).toBe(b);
    expect(history.follow(b, 3, 4)).toBe(c);
  });

  test("ignores other steps and undo/redo which did nothing", () => {
    const [a, b] = [mask(), mask()];
    const history = new SelectionTransformHistory();
    history.push({ before: a, after: b, depth: 1 });

    // A step made after the flip.
    expect(history.follow(b, 2, 1)).toBe(b);
    expect(history.follow(b, 1, 1)).toBe(b);
    expect(history.follow(b, 1, 0)).toBe(a);
    expect(history.follow(a, 0, 0)).toBe(a);
  });

  test("keeps a selection changed by the user", () => {
    const [a, b, other] = [mask(), mask(), mask()];
    const history = new SelectionTransformHistory();
    history.push({ before: a, after: b, depth: 1 });

    expect(history.follow(other, 1, 0)).toBe(other);
    expect(history.follow(undefined, 0, 1)).toBeUndefined();
  });

  test("doesn't redo steps replaced by a new action", () => {
    const [a, b] = [mask(), mask()];
    const history = new SelectionTransformHistory();
    history.push({ before: a, after: b, depth: 1 });
    history.follow(b, 1, 0);
    history.dropRedo();

    expect(history.follow(a, 0, 1)).toBe(a);
  });
});
