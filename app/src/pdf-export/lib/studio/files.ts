import { STUDIO_FOLDER_NAME, readStudioPatternId, studioDataFileName } from "./index.ts";

/** A file to write into a folder. */
export interface FolderFile {
  name: string;
  data: Uint8Array;
}

/**
 * Writes a set of files, replacing the existing ones. Other files in the folder are not touched.
 *
 * The browser writes every file into a temporary one next to it, and puts it in place when the stream is closed.
 * So all files are written completely first, and only then replaced one by one, in the given order:
 * put the file that confirms the whole set last.
 */
export async function writeFilesInOrder(dir: FileSystemDirectoryHandle, files: FolderFile[]) {
  const streams: { name: string; stream: FileSystemWritableFileStream }[] = [];
  let current = "";
  let closed = 0;
  try {
    for (const { name, data } of files) {
      current = name;
      const handle = await dir.getFileHandle(name, { create: true });
      const stream = await handle.createWritable();
      streams.push({ name, stream });
      await stream.write(data as Uint8Array<ArrayBuffer>);
    }
    for (const { name, stream } of streams) {
      current = name;
      await stream.close();
      closed++;
    }
  } catch (error) {
    await Promise.allSettled(streams.slice(closed).map(({ stream }) => stream.abort()));
    throw new Error(`${current}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

/** Reads a text file; `undefined` if there is no such file. */
export async function readTextFile(dir: FileSystemDirectoryHandle, name: string): Promise<string | undefined> {
  try {
    const handle = await dir.getFileHandle(name);
    return await (await handle.getFile()).text();
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") return undefined;
    throw error;
  }
}

/** Finds the folder of the file inside `root`, however deep it is. Returns `undefined` if the file is elsewhere. */
export async function findParentFolder(
  root: FileSystemDirectoryHandle,
  file: FileSystemFileHandle,
): Promise<FileSystemDirectoryHandle | undefined> {
  const path = await root.resolve(file);
  if (!path) return undefined;
  let dir = root;
  for (const name of path.slice(0, -1)) dir = await dir.getDirectoryHandle(name);
  return dir;
}

/** Opens (or creates) the export folder next to the pattern file. */
export function openStudioFolder(patternFolder: FileSystemDirectoryHandle) {
  return patternFolder.getDirectoryHandle(STUDIO_FOLDER_NAME, { create: true });
}

/** Finds the previous export of the pattern next to its file, and the names of its data files. */
export async function findStudioExport(
  patternFolder: FileSystemDirectoryHandle,
  patternId: string,
): Promise<{ folder: FileSystemDirectoryHandle; names: string[] } | undefined> {
  let folder;
  try {
    folder = await patternFolder.getDirectoryHandle(STUDIO_FOLDER_NAME);
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") return undefined;
    throw error;
  }
  const names: string[] = [];
  for await (const name of folder.keys()) {
    if (!name.endsWith(studioDataFileName(""))) continue;
    if (readStudioPatternId((await readTextFile(folder, name)) ?? "") === patternId) names.push(name);
  }
  return names.length ? { folder, names } : undefined;
}

// === Folders the user has let the app write to ===

/** Handles can be stored only in IndexedDB. The editor has its own database with its own versions, so don't share it. */
const DB_NAME = "embroiderly-folders";
const STORE = "folders";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.addEventListener("success", () => resolve(req.result));
    req.addEventListener("error", () => reject(req.error ?? new Error("IndexedDB request failed")));
  });
}

async function withStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const open = indexedDB.open(DB_NAME, 1);
  open.addEventListener("upgradeneeded", () => open.result.createObjectStore(STORE, { autoIncrement: true }));
  const db = await request(open);
  try {
    return await request(action(db.transaction(STORE, mode).objectStore(STORE)));
  } finally {
    db.close();
  }
}

export function loadFolders(): Promise<FileSystemDirectoryHandle[]> {
  return withStore("readonly", (store) => store.getAll() as IDBRequest<FileSystemDirectoryHandle[]>);
}

/** The common folder of all patterns has a key of its own, and is one of the known folders as well. */
const WORK_FOLDER_KEY = "work";

export function loadWorkFolder(): Promise<FileSystemDirectoryHandle | undefined> {
  return withStore(
    "readonly",
    (store) => store.get(WORK_FOLDER_KEY) as IDBRequest<FileSystemDirectoryHandle | undefined>,
  );
}

export async function saveWorkFolder(folder: FileSystemDirectoryHandle) {
  await withStore("readwrite", (store) => store.put(folder, WORK_FOLDER_KEY));
}

export async function rememberFolder(folder: FileSystemDirectoryHandle) {
  for (const known of await loadFolders()) if (await known.isSameEntry(folder)) return;
  await withStore("readwrite", (store) => store.add(folder));
}

/** The permission methods are only in Chromium, so they aren't in the TypeScript DOM library. */
interface HandleWithPermissions {
  queryPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
}

/** Whether the folder can be written to. After a restart the app has to ask for it again (the desktop one silently). */
export async function ensureWritable(folder: FileSystemDirectoryHandle): Promise<boolean> {
  const handle = folder as unknown as HandleWithPermissions;
  if ((await handle.queryPermission({ mode: "readwrite" })) === "granted") return true;
  return (await handle.requestPermission({ mode: "readwrite" })) === "granted";
}

/** Finds the folder of the pattern file among the folders the user has chosen before. */
export async function findKnownFolder(file: FileSystemFileHandle): Promise<FileSystemDirectoryHandle | undefined> {
  for (const root of await loadFolders()) {
    try {
      // Whether the file is inside is known without a permission, so ask only for the folder that fits.
      if (!(await root.resolve(file))) continue;
      if (!(await ensureWritable(root))) continue;
      const folder = await findParentFolder(root, file);
      if (folder) return folder;
    } catch {
      // The folder was moved or deleted.
    }
  }
  return undefined;
}
