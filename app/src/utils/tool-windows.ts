import { invoke } from "@tauri-apps/api/core";

import type { ImageImportState } from "~/components/image-import/state.ts";

import { currentWindowLabel } from "./windows.ts";

/**
 * Tool windows show a single dialog (the PDF export or the image import) apart from the window it was opened from.
 *
 * All windows of the application share the origin, so they talk over a `BroadcastChannel`,
 * and a tool window restores the pattern from the shared IndexedDB.
 * It never changes the pattern itself: the changes are sent to the window where the pattern is open.
 */

/** What a tool window needs to continue from where the dialog was. */
export type ToolWindowTask =
  | {
      kind: "pdf-export";
      patternId: string;
      title: string;
      /** The serialized PDF with unsaved changes, and the one they are compared with. */
      pdf: Uint8Array;
      savedPdf: Uint8Array;
    }
  | { kind: "image-import"; state: ImageImportState };

/** Injected by the Tauri backend into a tool window. */
export interface ToolWindowInfo {
  /** Identifies the task to ask the opener for. */
  token: string;
  /** The label of the window which has opened this one. */
  opener: string;
}

/** The requests windows send to each other. */
interface WindowRequests {
  /** Takes the task the tool window was opened for. */
  "get-task": { params: { token: string }; result: ToolWindowTask };
  /** Stores the PDF in the pattern. Answered by the window where the pattern is open. */
  "save-pdf": { params: { patternId: string; base: Uint8Array; pdf: Uint8Array }; result: void };
  /** Opens the imported pattern. Answered by the opener. */
  "finish-import": { params: { opener: string; pattern: Uint8Array }; result: void };
  /** Switches to the pattern. Answered by the window where the pattern is open. */
  "show-pattern": { params: { patternId: string; filePath: string }; result: void };
}
type RequestMethod = keyof WindowRequests;

type WindowMessage =
  | { type: "request"; id: string; method: RequestMethod; params: unknown }
  | { type: "response"; id: string; result?: unknown; error?: string }
  | { type: "pattern-changed"; patternId: string };

let sharedChannel: BroadcastChannel | undefined;
function channel() {
  return (sharedChannel ??= new BroadcastChannel("embroiderly-windows"));
}

function post(message: WindowMessage) {
  // It is a channel, not a window, so there is no target origin.
  // oxlint-disable-next-line unicorn/require-post-message-target-origin
  channel().postMessage(message);
}

function listen(listener: (message: WindowMessage) => void) {
  const handler = (event: MessageEvent<WindowMessage>) => listener(event.data);
  channel().addEventListener("message", handler);
  return () => channel().removeEventListener("message", handler);
}

/** Sends a request to other windows. Rejects if the window fails to handle it or none answers in time. */
export function sendWindowRequest<M extends RequestMethod>(
  method: M,
  params: WindowRequests[M]["params"],
  timeout = 30_000,
): Promise<WindowRequests[M]["result"]> {
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const stop = listen((message) => {
      if (message.type !== "response" || message.id !== id) return;
      finish();
      if (message.error === undefined) resolve(message.result as WindowRequests[M]["result"]);
      else reject(new Error(message.error));
    });
    const timer = setTimeout(() => {
      finish();
      reject(new Error(`No window has answered the "${method}" request`));
    }, timeout);
    function finish() {
      stop();
      clearTimeout(timer);
    }

    post({ type: "request", id, method, params });
  });
}

/**
 * Handles requests of other windows.
 * The handler returns `undefined` if the request is for another window.
 */
export function onWindowRequest<M extends RequestMethod>(
  method: M,
  handler: (params: WindowRequests[M]["params"]) => Promise<WindowRequests[M]["result"]> | undefined,
) {
  return listen(async (message) => {
    if (message.type !== "request" || message.method !== method) return;
    const { id } = message;
    try {
      const promise = handler(message.params as WindowRequests[M]["params"]);
      if (promise) post({ type: "response", id, result: await promise });
    } catch (error) {
      post({ type: "response", id, error: error instanceof Error ? error.message : String(error) });
    }
  });
}

/** Tells other windows that the pattern was changed here. */
export function notifyPatternChanged(patternId: string) {
  post({ type: "pattern-changed", patternId });
}

export function onPatternChanged(listener: (patternId: string) => void) {
  return listen((message) => {
    if (message.type === "pattern-changed") listener(message.patternId);
  });
}

/** How long a new window may take to start. */
const START_TIMEOUT = 20_000;

/** Opens a tool window. Resolves once the window has taken the task over, so the dialog can be closed here. */
export async function openToolWindow(task: ToolWindowTask) {
  const tool: ToolWindowInfo = { token: crypto.randomUUID(), opener: currentWindowLabel() };

  let stop: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const taken = new Promise<void>((resolve, reject) => {
    stop = onWindowRequest("get-task", ({ token }) => {
      if (token !== tool.token) return undefined;
      resolve();
      return Promise.resolve(task);
    });
    timer = setTimeout(() => reject(new Error("The new window has not started")), START_TIMEOUT);
  });

  try {
    await invoke<string>("open_tool_window", { tool });
    await taken;
  } finally {
    stop?.();
    clearTimeout(timer);
  }
}
