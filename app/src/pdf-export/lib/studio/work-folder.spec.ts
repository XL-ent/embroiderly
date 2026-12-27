import { describe, expect, test } from "vitest";

import {
  collectionTitle,
  createPatternFile,
  findPatternPlace,
  isSharedFolder,
  matchCollection,
  newCollectionFolder,
  readWorkFolder,
} from "./work-folder.ts";

interface Tree {
  [name: string]: Tree | string;
}

/** A folder over a plain object: strings are files. */
function folder(tree: Tree, name = "Work"): FileSystemDirectoryHandle {
  const get = (child: string, kind: "file" | "directory", create?: boolean) => {
    if (!(child in tree)) {
      if (!create) return Promise.reject(new DOMException(child, "NotFoundError"));
      tree[child] = kind === "file" ? "" : {};
    }
    return Promise.resolve(handle(child));
  };
  const handle = (child: string) => {
    const value = tree[child]!;
    return typeof value === "string" ? { kind: "file", name: child } : folder(value, child);
  };
  return {
    kind: "directory",
    name,
    getDirectoryHandle: (child: string, options?: { create?: boolean }) => get(child, "directory", options?.create),
    getFileHandle: (child: string, options?: { create?: boolean }) => get(child, "file", options?.create),
    async *keys() {
      yield* await Promise.resolve(Object.keys(tree));
    },
    async *entries() {
      for (const child of await Promise.resolve(Object.keys(tree))) yield [child, handle(child)];
    },
  } as unknown as FileSystemDirectoryHandle;
}

const createTree = (): Tree => ({
  "SG04 Sage Lupines": {
    "SG04-LU Lupines": { "SG04-LU Lupines.embproj": "old", Export: {} },
    // Prepared beforehand, with the files of another program only.
    "SG04-CR_WC-D Crocuses": { "old.xsd": "" },
  },
  "SG10 Quiet Farm": { Piggies: { "Piggies.embproj": "old" } },
  Export: {},
  _studio: {},
  "loose.embproj": "",
});

describe("collections", () => {
  const folders = ["SG04 Sage Lupines", "SG10 Quiet Farm", "Gifts"];

  test("lists only the folders of collections", async () => {
    const { collections } = await readWorkFolder(folder(createTree()));
    expect(collections.map(({ name }) => name)).toEqual(["SG04 Sage Lupines", "SG10 Quiet Farm"]);
  });

  test.each([
    ["quiet farm", "", "SG10 Quiet Farm"],
    ["SG10 Quiet Farm", "", "SG10 Quiet Farm"],
    ["SG04", "", "SG04 Sage Lupines"],
    ["", "SG04-CR_WC-D", "SG04 Sage Lupines"],
    ["SG04", "SG04-CR_WC-D", "SG04 Sage Lupines"],
    ["Gifts", "SG04-CR", "Gifts"],
    // The code says one thing and the name another: let the user decide.
    ["Roses", "SG04-CR", undefined],
    ["", "SG05-A", undefined],
    ["", "", undefined],
  ])("finds the folder of the collection %j, SKU %j", (collection, sku, expected) => {
    expect(matchCollection(folders, collection, sku)).toBe(expected);
  });

  test("puts the code before the name of a new collection, and takes it off", () => {
    expect(newCollectionFolder("Roses: red", "SG05-A")).toBe("SG05 Roses red");
    expect(newCollectionFolder("SG05", "SG05-A")).toBe("SG05");
    expect(newCollectionFolder("Roses", "")).toBe("Roses");
    expect(collectionTitle("SG04 Sage Lupines")).toBe("Sage Lupines");
    expect(collectionTitle("Quiet Farm")).toBe("Quiet Farm");
    expect(collectionTitle("SG04")).toBe("SG04");
  });
});

describe("findPatternPlace", () => {
  const find = async (collection: string, sku: string, title: string) =>
    findPatternPlace(await readWorkFolder(folder(createTree())), { collection, sku, title });

  test("makes a folder for every pattern", async () => {
    expect(await find("SG10 Quiet Farm", "SG10-HN", "Hens")).toEqual({
      collection: "SG10 Quiet Farm",
      folder: "SG10-HN Hens",
      file: "SG10-HN Hens.embproj",
      isNewCollection: false,
    });
    expect(await find("Roses?", "", "Red")).toMatchObject({
      collection: "Roses",
      folder: "Red",
      isNewCollection: true,
    });
  });

  test("tells when the SKU is taken, even in another collection", async () => {
    expect((await find("SG10 Quiet Farm", "sg04-lu", "New")).taken).toBe("SG04 Sage Lupines/SG04-LU Lupines");
    expect((await find("SG10 Quiet Farm", "", "piggies")).taken).toBe("SG10 Quiet Farm/Piggies");
    expect((await find("SG04 Sage Lupines", "", "Piggies")).taken).toBeUndefined();
    // Only the beginning of the SKU is the same.
    expect((await find("SG04 Sage Lupines", "SG04", "Piggies")).taken).toBeUndefined();
  });

  test("uses the folder prepared for the SKU", async () => {
    const place = await find("sg04 sage lupines", "SG04-CR_WC-D", "Spring");
    expect(place).toMatchObject({ collection: "SG04 Sage Lupines", folder: "SG04-CR_WC-D Crocuses" });
    expect(place.taken).toBeUndefined();
  });
});

describe("createPatternFile", () => {
  test("creates the folders and never takes an existing pattern", async () => {
    const tree = createTree();
    const root = folder(tree);
    const place = { collection: "Roses", folder: "Red", file: "Red.embproj", isNewCollection: true };
    expect((await createPatternFile(root, place))?.name).toBe("Red.embproj");
    expect(tree["Roses"]).toEqual({ Red: { "Red.embproj": "" } });

    const before = structuredClone(tree);
    expect(await createPatternFile(root, place)).toBeUndefined();
    expect(tree).toEqual(before);
  });
});

test("isSharedFolder", async () => {
  expect(await isSharedFolder(folder({ "a.embproj": "", "b.xsd": "", Export: {} }))).toBe(false);
  expect(await isSharedFolder(folder({ "a.embproj": "", "b.EMBPROJ": "" }))).toBe(true);
});
