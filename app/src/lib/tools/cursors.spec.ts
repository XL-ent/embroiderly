import { describe, expect, test } from "vitest";

import { createToolCursor } from "./cursors.ts";

const PATH = `<path fill="currentColor" d="M0 0h24v24H0z"/>`;

const decode = (cursor: string) => decodeURIComponent(cursor);

describe("createToolCursor", () => {
  test("uses the tip of the icon as the hotspot", () => {
    const cursor = createToolCursor("eyedropper", PATH);
    expect(cursor).toMatch(/^url\("data:image\/svg\+xml,[^"]+"\) 2 22, crosshair$/u);
    expect(decode(cursor)).toContain(PATH);
    expect(decode(cursor)).toContain('width="24"');
  });

  test("draws the eraser smaller and scales its hotspot", () => {
    const cursor = createToolCursor("eraser", PATH);
    expect(cursor).toMatch(/^url\("data:image\/svg\+xml,[^"]+"\) 5 15, crosshair$/u);
    expect(decode(cursor)).toContain('width="18" height="18" viewBox="0 0 24 24"');
  });

  test("draws an arrow with the tip at the hotspot for icons without a tip", () => {
    const cursor = createToolCursor("select-lasso", PATH);
    expect(cursor).toMatch(/^url\("data:image\/svg\+xml,[^"]+"\) 2 2, default$/u);
    expect(decode(cursor)).toContain(PATH);
    expect(decode(cursor)).toContain('width="32"');
  });
});
