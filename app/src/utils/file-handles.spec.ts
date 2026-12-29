import { invoke } from "@tauri-apps/api/core";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { findByFile, getFileHandleByPath, lastModified } from "./file-handles.ts";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

type Listener = (event: { data: unknown; additionalObjects?: unknown[] }) => void;

const file = (name: string) =>
  ({
    name,
    isSameEntry: (other: { name: string }) => Promise.resolve(other.name === name),
  }) as unknown as FileSystemFileHandle;

describe("getFileHandleByPath", () => {
  const listeners = new Set<Listener>();
  const send = (event: Parameters<Listener>[0]) => {
    for (const listener of listeners) listener(event);
  };

  beforeEach(() => {
    vi.stubGlobal("window", {
      chrome: {
        webview: {
          addEventListener: (_: string, listener: Listener) => listeners.add(listener),
          removeEventListener: (_: string, listener: Listener) => listeners.delete(listener),
        },
      },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(invoke).mockReset();
    listeners.clear();
  });

  test("returns the handle sent for this very request", async () => {
    vi.mocked(invoke).mockImplementation((_, args) => {
      const { token } = args as { token: string };
      send({ data: { type: "file-handle", token: "another" }, additionalObjects: [file("other.embproj")] });
      send({ data: { type: "file-handle", token }, additionalObjects: [file("own.embproj")] });
      return Promise.resolve(true);
    });

    expect((await getFileHandleByPath("C:\\own.embproj"))?.name).toBe("own.embproj");
    expect(listeners.size).toBe(0);
  });

  test("returns nothing if the webview can't create handles or doesn't answer", async () => {
    vi.mocked(invoke).mockResolvedValue(false);
    expect(await getFileHandleByPath("C:\\own.embproj")).toBeUndefined();

    vi.mocked(invoke).mockResolvedValue(true);
    expect(await getFileHandleByPath("C:\\own.embproj", 1)).toBeUndefined();
    expect(listeners.size).toBe(0);

    vi.stubGlobal("window", {});
    expect(await getFileHandleByPath("C:\\own.embproj")).toBeUndefined();
  });
});

test("findByFile finds the pattern by its file, skipping patterns without one", async () => {
  const handles: Record<string, FileSystemFileHandle | undefined> = { b: file("b.embproj"), c: file("c.embproj") };
  const patterns = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const getHandle = (id: string) => Promise.resolve(handles[id]);

  expect(await findByFile(patterns, file("c.embproj"), getHandle)).toEqual({ id: "c" });
  expect(await findByFile(patterns, file("d.embproj"), getHandle)).toBeUndefined();
});

describe("lastModified", () => {
  /** After a restart, a remembered file can't be read until the permission is given. */
  function rememberedFile(permission: Promise<"granted" | "denied">) {
    let readable = false;
    return {
      async requestPermission() {
        readable = (await permission) === "granted";
      },
      getFile: () => (readable ? Promise.resolve({ lastModified: 42 }) : Promise.reject(new Error("NotAllowedError"))),
    } as unknown as FileSystemFileHandle;
  }

  test("asks for the permission to read a remembered file", async () => {
    expect(await lastModified(rememberedFile(Promise.resolve("granted")))).toBe(42);
  });

  test("returns nothing if the file can't be read", async () => {
    expect(await lastModified(rememberedFile(Promise.resolve("denied")))).toBeUndefined();
    expect(await lastModified(rememberedFile(Promise.reject(new Error("SecurityError"))))).toBeUndefined();
    expect(await lastModified(undefined)).toBeUndefined();
  });
});
