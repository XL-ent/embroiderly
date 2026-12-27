import { expect, test } from "vitest";

import { pendingStudioExports, runStudioExport } from "./queue.ts";

test("exports one by one, and only the last save of a pattern", async () => {
  const log: string[] = [];
  let release = () => {};
  const job = (name: string) => async () => {
    log.push(`${name} started`);
    if (name === "a1") {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    }
    log.push(`${name} finished`);
  };

  expect(pendingStudioExports()).toBeUndefined();
  const results = [
    runStudioExport("a", job("a1")),
    runStudioExport("a", job("a2")),
    runStudioExport("b", job("b1")),
    runStudioExport("a", job("a3")),
  ];
  release();
  await pendingStudioExports();

  expect(log).toEqual(["a1 started", "a1 finished", "a3 started", "a3 finished", "b1 started", "b1 finished"]);
  expect(await Promise.all(results)).toEqual([true, false, true, true]);
  expect(pendingStudioExports()).toBeUndefined();
});
