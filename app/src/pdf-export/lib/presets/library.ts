import { BUILTIN_PDF_PRESET_ID, createPdfPresetId, packPdfPreset, unpackPdfPreset } from "./index.ts";
import type { PdfPreset } from "./index.ts";

/** Where the library keeps preset files: one folder per preset ID, one file per version. */
export interface PdfPresetStorage {
  listIds(): Promise<string[]>;
  listVersions(id: string): Promise<number[]>;
  read(id: string, version: number): Promise<Uint8Array>;
  write(id: string, version: number, data: Uint8Array): Promise<void>;
  remove(id: string, version?: number): Promise<void>;
}

/** How many versions of a preset the library keeps. */
export const PDF_PRESET_KEPT_VERSIONS = 10;

export interface PdfPresetVersionInfo {
  version: number;
  updatedAt: string;
  name: string;
}

export type PdfPresetImportStatus = "added" | "updated" | "outdated";

/**
 * The library of PDF presets on this computer.
 * Every save of a preset adds a new version; the latest one is used for exports, older ones can be restored.
 * The built-in preset is not stored: it comes with the app and can't be changed, only copied.
 */
export class PdfPresetLibrary {
  constructor(
    private readonly storage: PdfPresetStorage,
    private readonly builtin: PdfPreset,
  ) {}

  /** The built-in preset and the latest versions of the stored ones. */
  async list(): Promise<PdfPreset[]> {
    const presets = [this.builtin];
    for (const id of await this.storage.listIds()) {
      try {
        const preset = await this.get(id);
        if (preset) presets.push(preset);
      } catch {
        // A broken file must not hide the other presets.
      }
    }
    return presets;
  }

  /** The latest version of the preset, or a specific one. */
  async get(id: string, version?: number): Promise<PdfPreset | undefined> {
    if (id === BUILTIN_PDF_PRESET_ID) return this.builtin;
    const versions = await this.storage.listVersions(id);
    const wanted = version ?? Math.max(...versions);
    if (!versions.includes(wanted)) return undefined;
    return unpackPdfPreset(await this.storage.read(id, wanted));
  }

  async versions(id: string): Promise<PdfPresetVersionInfo[]> {
    if (id === BUILTIN_PDF_PRESET_ID) return [];
    const result: PdfPresetVersionInfo[] = [];
    for (const version of (await this.storage.listVersions(id)).sort((a, b) => b - a)) {
      const { updatedAt, name } = unpackPdfPreset(await this.storage.read(id, version));
      result.push({ version, updatedAt, name });
    }
    return result;
  }

  /** Saves the preset as its next version and returns what was saved. */
  async save(preset: PdfPreset): Promise<PdfPreset> {
    if (preset.id === BUILTIN_PDF_PRESET_ID) throw new Error("The built-in preset can't be changed");
    const versions = await this.storage.listVersions(preset.id);
    const version = versions.length ? Math.max(...versions) + 1 : 1;
    return this.write({ ...preset, version, updatedAt: new Date().toISOString() });
  }

  /** Saves a copy of the preset under a new ID and name. */
  saveAsNew(preset: PdfPreset, name: string): Promise<PdfPreset> {
    return this.write({
      ...preset,
      id: createPdfPresetId(name),
      name,
      version: 1,
      updatedAt: new Date().toISOString(),
    });
  }

  async rename(id: string, name: string) {
    const preset = await this.require(id);
    return this.save({ ...preset, name });
  }

  async duplicate(id: string, name: string) {
    return this.saveAsNew(await this.require(id), name);
  }

  /** Makes an older version the latest one again; the versions in between are kept. */
  async restore(id: string, version: number) {
    const preset = await this.get(id, version);
    if (!preset) throw new Error(`No version ${version} of preset ${id}`);
    return this.save(preset);
  }

  async delete(id: string) {
    if (id === BUILTIN_PDF_PRESET_ID) throw new Error("The built-in preset can't be deleted");
    await this.storage.remove(id);
  }

  /** The `.sgtpl` file of the latest version. */
  async export(id: string): Promise<Uint8Array> {
    return packPdfPreset(await this.require(id));
  }

  /**
   * Adds a preset from a `.sgtpl` file.
   * A newer version of a preset that is already in the library replaces it (older versions stay restorable).
   * An older or the same version is not saved unless `force` is set, and the status is `outdated`.
   */
  async import(
    data: Uint8Array,
    options?: { force?: boolean },
  ): Promise<{
    preset: PdfPreset;
    status: PdfPresetImportStatus;
  }> {
    const preset = unpackPdfPreset(data);
    if (preset.id === BUILTIN_PDF_PRESET_ID) {
      // Somebody exported a copy of the built-in preset by hand: keep it as an ordinary one.
      return { preset: await this.saveAsNew(preset, preset.name), status: "added" };
    }

    const versions = await this.storage.listVersions(preset.id);
    if (!versions.length) return { preset: await this.write(preset), status: "added" };

    const latest = Math.max(...versions);
    if (preset.version > latest) return { preset: await this.write(preset), status: "updated" };
    if (options?.force) return { preset: await this.save(preset), status: "updated" };
    return { preset, status: "outdated" };
  }

  private async require(id: string) {
    const preset = await this.get(id);
    if (!preset) throw new Error(`No preset ${id}`);
    return preset;
  }

  private async write(preset: PdfPreset) {
    await this.storage.write(preset.id, preset.version, packPdfPreset(preset));
    await this.prune(preset.id);
    return preset;
  }

  private async prune(id: string) {
    const versions = (await this.storage.listVersions(id)).sort((a, b) => b - a);
    for (const version of versions.slice(PDF_PRESET_KEPT_VERSIONS)) await this.storage.remove(id, version);
  }
}

/** Keeps presets in memory. For tests. */
export class MemoryPdfPresetStorage implements PdfPresetStorage {
  readonly files = new Map<string, Map<number, Uint8Array>>();

  listIds() {
    return Promise.resolve([...this.files.keys()].filter((id) => this.files.get(id)!.size > 0));
  }
  listVersions(id: string) {
    return Promise.resolve([...(this.files.get(id)?.keys() ?? [])]);
  }
  read(id: string, version: number) {
    const data = this.files.get(id)?.get(version);
    if (!data) return Promise.reject(new Error(`No version ${version} of preset ${id}`));
    return Promise.resolve(data);
  }
  write(id: string, version: number, data: Uint8Array) {
    if (!this.files.has(id)) this.files.set(id, new Map());
    this.files.get(id)!.set(version, data);
    return Promise.resolve();
  }
  remove(id: string, version?: number) {
    if (version === undefined) this.files.delete(id);
    else this.files.get(id)?.delete(version);
    return Promise.resolve();
  }
}

/** Keeps presets in the Origin Private File System, next to the palettes and fonts of the app. */
export class OpfsPdfPresetStorage implements PdfPresetStorage {
  private static readonly DIR = "pdf-presets";

  private async root() {
    const opfs = await navigator.storage.getDirectory();
    return opfs.getDirectoryHandle(OpfsPdfPresetStorage.DIR, { create: true });
  }

  private async dir(id: string, create = false) {
    try {
      return await (await this.root()).getDirectoryHandle(id, { create });
    } catch {
      return undefined;
    }
  }

  private static fileName(version: number) {
    return `${String(version).padStart(5, "0")}.sgtpl`;
  }

  async listIds() {
    const ids: string[] = [];
    for await (const name of (await this.root()).keys()) ids.push(name);
    return ids;
  }

  async listVersions(id: string) {
    const dir = await this.dir(id);
    if (!dir) return [];
    const versions: number[] = [];
    for await (const name of dir.keys()) {
      const version = Math.trunc(Number(name.replace(/\.sgtpl$/u, "")));
      if (name.endsWith(".sgtpl") && version > 0) versions.push(version);
    }
    return versions;
  }

  async read(id: string, version: number) {
    const dir = await this.dir(id);
    if (!dir) throw new Error(`No preset ${id}`);
    const file = await (await dir.getFileHandle(OpfsPdfPresetStorage.fileName(version))).getFile();
    return new Uint8Array(await file.arrayBuffer());
  }

  async write(id: string, version: number, data: Uint8Array) {
    const dir = await this.dir(id, true);
    if (!dir) throw new Error(`Can't create the folder of preset ${id}`);
    const handle = await dir.getFileHandle(OpfsPdfPresetStorage.fileName(version), { create: true });
    const writable = await handle.createWritable();
    // @ts-expect-error `Uint8Array` works just fine here.
    await writable.write(data);
    await writable.close();
  }

  async remove(id: string, version?: number) {
    if (version === undefined) {
      await (await this.root()).removeEntry(id, { recursive: true }).catch(() => undefined);
      return;
    }
    await (await this.dir(id))?.removeEntry(OpfsPdfPresetStorage.fileName(version)).catch(() => undefined);
  }
}
