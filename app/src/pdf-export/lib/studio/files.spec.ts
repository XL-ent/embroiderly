import { describe, expect, test } from "vitest";

import { findParentFolder, writeFilesInOrder } from "./files.ts";

/** A folder that, like the browser, replaces a file only when its stream is closed. */
function fakeFolder(options: { failOnWrite?: string; failOnClose?: string } = {}) {
  const content = new Map<string, string>();
  const log: string[] = [];
  const dir = {
    getFileHandle: (name: string) =>
      Promise.resolve({
        createWritable: () => {
          let written = "";
          return Promise.resolve({
            write: (data: Uint8Array) => {
              if (name === options.failOnWrite) return Promise.reject(new Error("Disk is full"));
              written = new TextDecoder().decode(data);
              log.push(`write ${name}`);
              return Promise.resolve();
            },
            close: () => {
              if (name === options.failOnClose) return Promise.reject(new Error("File is open"));
              content.set(name, written);
              log.push(`close ${name}`);
              return Promise.resolve();
            },
            abort: () => {
              log.push(`abort ${name}`);
              return Promise.resolve();
            },
          });
        },
      }),
  } as unknown as FileSystemDirectoryHandle;
  return { dir, content, log };
}

const files = ["a.pdf", "b.png", "data.json"].map((name) => ({ name, data: new TextEncoder().encode(`new ${name}`) }));

describe("writeFilesInOrder", () => {
  test("replaces files only after all of them are written, the last one at the end", async () => {
    const { dir, log } = fakeFolder();
    await writeFilesInOrder(dir, files);
    expect(log).toEqual([
      "write a.pdf",
      "write b.png",
      "write data.json",
      "close a.pdf",
      "close b.png",
      "close data.json",
    ]);
  });

  test("replaces nothing if a file can't be written", async () => {
    const { dir, content, log } = fakeFolder({ failOnWrite: "b.png" });
    await expect(writeFilesInOrder(dir, files)).rejects.toThrow("b.png: Disk is full");
    expect(content.size).toBe(0);
    expect(log).toContain("abort a.pdf");
  });

  test("doesn't confirm the set if a file can't be replaced", async () => {
    const { dir, content } = fakeFolder({ failOnClose: "b.png" });
    await expect(writeFilesInOrder(dir, files)).rejects.toThrow("b.png: File is open");
    expect([...content.keys()]).toEqual(["a.pdf"]);
  });
});

describe("findParentFolder", () => {
  const file = {} as FileSystemFileHandle;
  const folder = (name: string, path: string[] | null) =>
    ({
      name,
      resolve: () => Promise.resolve(path),
      getDirectoryHandle: (child: string) => Promise.resolve(folder(`${name}/${child}`, null)),
    }) as unknown as FileSystemDirectoryHandle;

  test("goes down to the folder of the file", async () => {
    expect((await findParentFolder(folder("Work", ["LU.embproj"]), file))?.name).toBe("Work");
    expect((await findParentFolder(folder("Work", ["SG04", "LU", "LU.embproj"]), file))?.name).toBe("Work/SG04/LU");
  });

  test("tells when the file is elsewhere", async () => {
    expect(await findParentFolder(folder("Other", null), file)).toBeUndefined();
  });
});
