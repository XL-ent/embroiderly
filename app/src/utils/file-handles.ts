import { invoke } from "@tauri-apps/api/core";

/** The part of the WebView2 API used here. Only Windows has it. */
interface WebView2 {
  addEventListener(type: "message", listener: (event: WebView2MessageEvent) => void): void;
  removeEventListener(type: "message", listener: (event: WebView2MessageEvent) => void): void;
}
interface WebView2MessageEvent {
  data: unknown;
  /** Objects sent by the application along with the message. */
  additionalObjects?: ArrayLike<unknown>;
}

const HANDLE_TIMEOUT = 5000;

/**
 * Returns the handle of a file passed to the application by its path (e.g. by a double-click in the file manager).
 * It is the same as the handle of a file picked in the dialog, so the file can be saved, remembered and compared.
 * Returns `undefined` if the system webview can't create such handles.
 */
export async function getFileHandleByPath(
  path: string,
  timeout = HANDLE_TIMEOUT,
): Promise<FileSystemFileHandle | undefined> {
  const webview = (window as { chrome?: { webview?: WebView2 } }).chrome?.webview;
  if (!webview) return undefined;

  const token = crypto.randomUUID();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let listener: ((event: WebView2MessageEvent) => void) | undefined;
  const received = new Promise<FileSystemFileHandle | undefined>((resolve) => {
    listener = ({ data, additionalObjects }) => {
      const message = data as { type?: string; token?: string } | null;
      if (message?.type !== "file-handle" || message.token !== token) return;
      resolve(additionalObjects?.[0] as FileSystemFileHandle | undefined);
    };
    webview.addEventListener("message", listener);
    timer = setTimeout(() => resolve(undefined), timeout);
  });

  try {
    if (!(await invoke<boolean>("send_file_handle", { path, token }))) return undefined;
    return await received;
  } finally {
    clearTimeout(timer);
    if (listener) webview.removeEventListener("message", listener);
  }
}

/** Returns the pattern whose file is the given one. */
export async function findByFile<T extends { id: string }>(
  patterns: T[],
  file: FileSystemFileHandle,
  getHandle: (id: string) => Promise<FileSystemFileHandle | undefined>,
): Promise<T | undefined> {
  for (const pattern of patterns) {
    const handle = await getHandle(pattern.id);
    if (handle && (await handle.isSameEntry(file))) return pattern;
  }
  return undefined;
}

/**
 * Returns when the file was changed last, or `undefined` if it can't be read (e.g. it was moved).
 * After a restart, a remembered file may be written on saving, but reading it needs a permission of its own,
 * which is only given right after a user action.
 */
export async function lastModified(file: FileSystemFileHandle | undefined): Promise<number | undefined> {
  try {
    const { requestPermission } = (file ?? {}) as {
      requestPermission?: (options: { mode: "read" }) => Promise<PermissionState>;
    };
    await requestPermission?.call(file, { mode: "read" }).catch(() => {});
    return (await file?.getFile())?.lastModified;
  } catch {
    return undefined;
  }
}
