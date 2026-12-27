/** Exports that wait for their turn. Of several saves of the same pattern only the last one matters. */
interface Waiting {
  job: () => Promise<void>;
  resolve: (done: boolean) => void;
}
const waiting = new Map<string, Waiting>();
let running: Promise<void> | undefined;

async function run() {
  // One at a time: two exports of the same pattern would write the same files.
  for (;;) {
    const next = waiting.entries().next();
    if (next.done) return;
    const [id, { job, resolve }] = next.value;
    waiting.delete(id);
    await job();
    resolve(true);
  }
}

/**
 * Runs the export in the background. The job handles its errors on its own.
 * Resolves when the job is over, with `false` if a later one has replaced it before it started.
 */
export function runStudioExport(id: string, job: () => Promise<void>): Promise<boolean> {
  waiting.get(id)?.resolve(false);
  const result = new Promise<boolean>((resolve) => {
    waiting.set(id, { job, resolve });
  });
  running ??= run().finally(() => {
    running = undefined;
  });
  return result;
}

/** The exports in progress, if any: closing the window would stop them halfway. */
export function pendingStudioExports(): Promise<void> | undefined {
  return running;
}
