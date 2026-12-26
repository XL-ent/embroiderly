import { createSharedComposable } from "@vueuse/core";
import { showOpenFilePicker, showSaveFilePicker } from "show-open-file-picker";
import type {
  FilePickerAcceptType,
  ShowOpenFilePickerOptions as FilePickerOpenOptions,
  ShowSaveFilePickerOptions as FilePickerSaveOptions,
} from "show-open-file-picker/types";

type FilePickerOpenReturn<T extends FilePickerOpenOptions> =
  | (T["multiple"] extends true ? FileSystemFileHandle[] : FileSystemFileHandle)
  | null;

export const useFilePicker = createSharedComposable(() => ({
  ids: {
    pattern: "patterns",
    palette: "palettes",
    font: "fonts",
    image: "images",
    pdf: "patterns", // PDFs should colocated with their source patterns.
    pdfPreset: "pdf-presets",
    other: "other",
  },

  filters: {
    /** Matches any supported pattern types (`.embproj`, `.oxs`, `.xsd`). */
    pattern: [
      {
        description: "Cross-Stitch Patterns",
        accept: { "application/octet-stream": [".embproj", ".oxs", ".xsd"] },
      },
    ] satisfies FilePickerAcceptType[],

    /** Matches `.embproj` patterns. */
    embproj: [
      {
        description: "Embroidery Project",
        accept: { "application/octet-stream": [".embproj"] },
      },
    ] satisfies FilePickerAcceptType[],

    /** Matches `.oxs` patterns. */
    oxs: [
      {
        description: "OXS",
        accept: { "application/octet-stream": [".oxs"] },
      },
    ] satisfies FilePickerAcceptType[],

    /** Matches any supported image types (`.png`, `.jpg`, `.jpeg`, `.webp`). */
    image: [
      {
        description: "Images",
        accept: { "image/*": [".png", ".jpg", ".jpeg", ".webp"] },
      },
    ] satisfies FilePickerAcceptType[],

    /** Matches PNG images. */
    png: [{ description: "PNG", accept: { "image/png": [".png"] } }] satisfies FilePickerAcceptType[],

    /** Matches JPEG images. */
    jpeg: [{ description: "JPEG", accept: { "image/jpeg": [".jpg", ".jpeg"] } }] satisfies FilePickerAcceptType[],

    /** Matches `.pdf` documents. */
    pdf: [
      {
        description: "PDF",
        accept: { "application/pdf": [".pdf"] },
      },
    ] satisfies FilePickerAcceptType[],

    /** Matches PDF export presets (`.sgtpl`). */
    pdfPreset: [
      {
        description: "PDF Export Presets",
        accept: { "application/zip": [".sgtpl"] },
      },
    ] satisfies FilePickerAcceptType[],

    /** Matches any supported palette types (`.master`, `.user`, `.rng`, `.threads`, `.embpal`). */
    palette: [
      {
        description: "Palette files",
        accept: { "application/octet-stream": [".master", ".user", ".rng", ".threads", ".embpal"] },
      },
    ] satisfies FilePickerAcceptType[],

    /** Matches any supported font types (`.ttf`, `.otf`). */
    font: [
      {
        description: "Font files",
        accept: { "font/*": [".ttf", ".otf"] },
      },
    ] satisfies FilePickerAcceptType[],
  },

  /**
   * Opens a file picker dialog.
   * Returns the selected handle(s), or `null` if the user cancelled.
   */
  async open<T extends FilePickerOpenOptions>(options?: T): Promise<FilePickerOpenReturn<T>> {
    try {
      const handles = await showOpenFilePicker(options);
      return (options?.multiple ? handles : (handles[0] ?? null)) as FilePickerOpenReturn<T>;
    } catch (e) {
      if (e instanceof DOMException) return null;
      throw e;
    }
  },

  /**
   * Opens a save file picker dialog.
   * Returns the selected handle, or `null` if the user cancelled.
   */
  async save<T extends FilePickerSaveOptions>(options?: T) {
    try {
      return await showSaveFilePicker(options);
    } catch (e) {
      if (e instanceof DOMException) return null;
      throw e;
    }
  },

  /**
   * Opens a directory picker dialog with write access.
   * Returns the selected directory, or `null` if the user cancelled or the platform has no directory picker.
   */
  async directory(options?: FilePickerDirectoryOptions): Promise<FileSystemDirectoryHandle | null> {
    const picker = (window as WindowWithDirectoryPicker).showDirectoryPicker;
    if (!picker) return null;
    try {
      return await picker({ mode: "readwrite", ...options });
    } catch (e) {
      if (e instanceof DOMException) return null;
      throw e;
    }
  },

  /** Whether the platform can pick a directory (Chromium-based webviews and browsers can). */
  get canPickDirectory() {
    return typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === "function";
  },
}));

interface FilePickerDirectoryOptions {
  id?: string;
  mode?: "read" | "readwrite";
  /** Opens the picker in the folder of this file. */
  startIn?: FileSystemHandle;
}

/** `showDirectoryPicker` isn't in the TypeScript DOM library yet. */
interface WindowWithDirectoryPicker {
  showDirectoryPicker?: (options?: FilePickerDirectoryOptions) => Promise<FileSystemDirectoryHandle>;
}

export type { FilePickerOpenOptions, FilePickerSaveOptions, FilePickerDirectoryOptions };
