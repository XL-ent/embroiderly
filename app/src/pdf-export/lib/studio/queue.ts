/** Exports that wait for their turn. Of several saves of the same pattern only the last one matters. */
const waiting = new Map<string, () => Promise<void>>();
let running: Promise<void> | undefined;

async function run() {
  // One at a time: two exports of the same pattern would write the same files.
  for (;;) {
    const next = waiting.entries().next();
    if (next.done) return;
    const [id, job] = next.value;
    waiting.delete(id);
    await job();
  }
}

/** Runs the export in the background. The job handles its errors on its own. */
export function runStudioExport(id: string, job: () => Promise<void>) {
  waiting.set(id, job);
  running ??= run().finally(() => {
    running = undefined;
  });
}

/** The exports in progress, if any: closing the window would stop them halfway. */
export function pendingStudioExports(): Promise<void> | undefined {
  return running;
}
