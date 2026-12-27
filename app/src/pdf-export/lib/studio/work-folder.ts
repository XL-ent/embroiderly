import { pdfFolderName, sanitizeFileName } from "../file-names/";
import { suggestCollection } from "../meta/";

import { STUDIO_FOLDER_NAME } from "./index.ts";

/**
 * The common folder of all patterns: `<collection>/<SKU> <title>/<SKU> <title>.embproj`.
 * Every pattern has a folder of its own, so it has its own `Export` folder too.
 * Nothing that already exists is replaced or moved here.
 */

const PROJECT_EXTENSION = ".embproj";

/** The folders inside the common one, as they were when it was read. */
export interface WorkFolder {
  root: FileSystemDirectoryHandle;
  collections: { name: string; patterns: string[] }[];
}

/** Where a new pattern goes. */
export interface PatternPlace {
  collection: string;
  /** The folder of the pattern inside the collection. */
  folder: string;
  file: string;
  isNewCollection: boolean;
  /** The folder which already has a pattern with the same SKU (or the same name, without a SKU). */
  taken?: string;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const startsWithWord = (text: string, word: string) =>
  same(text, word) || text.toLowerCase().startsWith(`${word.toLowerCase()} `);

async function listFolders(dir: FileSystemDirectoryHandle): Promise<string[]> {
  const names: string[] = [];
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === "directory" && !/^[._]/u.test(name) && !same(name, STUDIO_FOLDER_NAME)) names.push(name);
  }
  return names.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

async function countProjects(dir: FileSystemDirectoryHandle): Promise<number> {
  let count = 0;
  for await (const name of dir.keys()) if (name.toLowerCase().endsWith(PROJECT_EXTENSION)) count++;
  return count;
}

/** Whether several patterns lie in the folder: they would share one `Export`. */
export async function isSharedFolder(dir: FileSystemDirectoryHandle): Promise<boolean> {
  return (await countProjects(dir)) > 1;
}

export async function readWorkFolder(root: FileSystemDirectoryHandle): Promise<WorkFolder> {
  const names = await listFolders(root);
  const collections = await Promise.all(
    names.map(async (name) => ({ name, patterns: await listFolders(await root.getDirectoryHandle(name)) })),
  );
  return { root, collections };
}

/** Finds the folder of the collection by its name, with or without the code, or by the code of the SKU. */
export function matchCollection(folders: string[], collection: string, sku: string): string | undefined {
  const name = sanitizeFileName(collection);
  const code = suggestCollection(sku);
  return (
    (name && folders.find((folder) => same(folder, name))) ||
    (name && folders.find((folder) => same(collectionTitle(folder), name))) ||
    // The collection may be known only by its code.
    (name && folders.find((folder) => same(suggestCollection(folder), name))) ||
    // A collection with another name isn't the one of the SKU, even if the code is the same.
    ((!name || same(name, code)) && code && folders.find((folder) => startsWithWord(folder, code))) ||
    undefined
  );
}

/** The name of a collection without its code: `SG04 Sage Lupines` is `Sage Lupines`. */
export function collectionTitle(folder: string): string {
  const [first = "", ...rest] = folder.split(" ");
  return rest.length && suggestCollection(first) === first ? rest.join(" ") : folder;
}

/** Suggests the folder name for a new collection: `<code> <name>`. */
export function newCollectionFolder(collection: string, sku: string): string {
  const name = sanitizeFileName(collection);
  const code = suggestCollection(sku);
  if (!name || !code) return name || code;
  return name.toLowerCase().startsWith(code.toLowerCase()) ? name : `${code} ${name}`;
}

/**
 * Finds the place for a pattern without creating anything.
 * A folder prepared for the SKU beforehand (without a pattern in it) is used as it is, whatever its title.
 */
export async function findPatternPlace(
  work: WorkFolder,
  pattern: { collection: string; sku: string; title: string },
): Promise<PatternPlace> {
  const name = pdfFolderName(pattern.sku, pattern.title);
  const sku = sanitizeFileName(pattern.sku);
  const typed = sanitizeFileName(pattern.collection);
  const target = work.collections.find((collection) => same(collection.name, typed));
  const collection = target?.name ?? typed;
  const place: PatternPlace = {
    collection,
    folder: name,
    file: `${name}${PROJECT_EXTENSION}`,
    isNewCollection: !target,
  };

  for (const { name: parent, patterns } of work.collections) {
    for (const folder of patterns) {
      // A SKU is the only one in the whole shop, a title only in its collection.
      const matches = (sku !== "" && startsWithWord(folder, sku)) || (parent === collection && same(folder, name));
      if (!matches) continue;
      const parentHandle = await work.root.getDirectoryHandle(parent);
      if (await countProjects(await parentHandle.getDirectoryHandle(folder))) {
        return { ...place, taken: `${parent}/${folder}` };
      }
      if (parent === collection) place.folder = folder;
    }
  }
  return place;
}

/** Creates the folders and an empty file for the pattern. Returns `undefined` if there is already such a file. */
export async function createPatternFile(
  root: FileSystemDirectoryHandle,
  place: PatternPlace,
): Promise<FileSystemFileHandle | undefined> {
  const collection = await root.getDirectoryHandle(place.collection, { create: true });
  const folder = await collection.getDirectoryHandle(place.folder, { create: true });
  if (await countProjects(folder)) return undefined;
  return await folder.getFileHandle(place.file, { create: true });
}
