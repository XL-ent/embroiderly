import { useConfirm, useToast } from "@embroiderly/ui";
import { readFile } from "@tauri-apps/plugin-fs";

import { createEventHook } from "@vueuse/core";
import { defineStore } from "pinia";
import { markRaw, ref, shallowReactive } from "vue";

import { useEditor, useEditorModals, useFilePicker, useI18n } from "~/composables/";
import { NoFileHandleError, UnsavedChangesError, UnsupportedPatternTypeError } from "~/lib/errors.ts";
import { Fabric, Pattern, isStandInTitle, ownPatternTitle, stripPatternExtension } from "~/lib/pattern/";
import { LoggerService, MetricsService } from "~/services/";
import { findByFile, getFileHandleByPath, lastModified } from "~/utils/file-handles.ts";
import { sendWindowRequest } from "~/utils/tool-windows.ts";
import { PATTERN_FILES_STORE_ID, openWindow, patternFilesStorageKey, patternsInOtherWindows } from "~/utils/windows.ts";

export interface OpenPattern {
  id: string;
  title: string;
  dirty: boolean;
  /** When the file was changed last, as of the moment it was opened or saved here. */
  fileModified?: number;
}

function isProjectFile(name: string) {
  return name.toLowerCase().endsWith(".embproj");
}

export const usePatternFileStore = defineStore(
  PATTERN_FILES_STORE_ID,
  () => {
    const { fluent } = useI18n();
    const confirm = useConfirm();
    const toast = useToast();
    const filePicker = useFilePicker();
    const modals = useEditorModals();

    const { editor, events, files } = useEditor();

    const currentPatternId = ref<string>();

    const openedPatterns = ref<OpenPattern[]>([]);

    const loading = ref(false);

    /** Listeners get the pattern while it is still open: saving waits for them, so they must be quick. */
    const patternSaved = createEventHook<{ id: string; changed: boolean }>();

    /**
     * Patterns already loaded into the frontend, by ID.
     * Several workspace panes may show patterns at once, and each pane keeps the same `Pattern` object,
     * so its canvas keeps the zoom and position when another pane becomes active.
     * Only the active pattern is edited, so an inactive one never gets stale.
     */
    const loadedPatterns = shallowReactive(new Map<string, Pattern>());

    function switchPattern(id: string) {
      currentPatternId.value = id;
    }

    function addOpenedPattern(id: string, title: string) {
      if (openedPatterns.value.some((p) => p.id === id)) return;
      openedPatterns.value.push({ id, title, dirty: false });
    }

    function removeOpenedPattern(id: string) {
      loadedPatterns.delete(id);
      const index = openedPatterns.value.findIndex((p) => p.id === id);
      if (index !== -1) openedPatterns.value.splice(index, 1);
    }

    function updateOpenedPattern(id: string, title: string) {
      const pattern = openedPatterns.value.find((p) => p.id === id);
      if (pattern) pattern.title = title;
    }

    async function loadPattern(id: string) {
      try {
        loading.value = true;
        return Pattern.deserialize(await editor.loadPattern(id));
      } finally {
        loading.value = false;
      }
    }

    /** Returns the already loaded pattern or loads it from the editor and keeps it for the next calls. */
    const loadingPatterns = new Map<string, Promise<Pattern>>();
    function getPattern(id: string): Promise<Pattern> {
      const loaded = loadedPatterns.get(id);
      if (loaded) return Promise.resolve(loaded);

      // Several panes may ask for the same pattern at once: they must all get the same object.
      let promise = loadingPatterns.get(id);
      if (!promise) {
        promise = loadPattern(id)
          .then((pattern) => {
            const raw = markRaw(pattern);
            // The pattern may have been closed while it was loading.
            if (openedPatterns.value.some((p) => p.id === id) && !loadedPatterns.has(id)) loadedPatterns.set(id, raw);
            return loadedPatterns.get(id) ?? raw;
          })
          .finally(() => loadingPatterns.delete(id));
        loadingPatterns.set(id, promise);
      }
      return promise;
    }

    /** Adds a Borsh-serialized pattern directly to the editor. Returns the pattern ID. */
    async function addPattern(pattern: Uint8Array): Promise<string> {
      try {
        loading.value = true;

        const result = await editor.addPattern(pattern);
        addOpenedPattern(result.id, result.title);

        return result.id;
      } finally {
        loading.value = false;
      }
    }

    async function openPattern(): Promise<string>;
    async function openPattern(options: { file: File }): Promise<string>;
    async function openPattern(options: { filePath: string }): Promise<string>;
    async function openPattern(options: { template: string }): Promise<string>;
    async function openPattern(options: { demo: string }): Promise<string>;
    async function openPattern(
      options?: { file: File } | { filePath: string } | { template: string } | { demo: string },
    ) {
      try {
        loading.value = true;

        let fileName: string;
        let result: { id: string; title: string; snapshot: Uint8Array };

        if (!options) {
          const fileHandle = await filePicker.open({
            types: filePicker.filters.pattern,
            id: filePicker.ids.pattern,
          });
          if (!fileHandle) return;

          fileName = fileHandle.name;
          result = await openFile(fileHandle);
        } else if ("file" in options) {
          const data = new Uint8Array(await options.file.arrayBuffer());

          fileName = options.file.name;
          result = await editor.openPatternFromData(data, fileName);
        } else if ("filePath" in options) {
          if (!__TAURI__) return;

          fileName = options.filePath.replaceAll("\\", "/").split("/").pop() ?? options.filePath;

          // Other formats don't keep everything about the pattern, so it is not saved back to such a file.
          const handle = isProjectFile(fileName) ? await projectFileHandle(options.filePath) : undefined;
          if (handle) {
            const opened = await findByFile(openedPatterns.value, handle, (id) => editor.getFileHandle(id));
            if (opened) return await reopenPattern(opened.id, handle);
            if (await showInOtherWindow(handle, options.filePath)) return;

            result = await openFile(handle);
          } else {
            result = await editor.openPatternFromData(await readFile(options.filePath), fileName);
          }
        } else if ("template" in options) {
          const data = await files.loadPatternTemplate(options.template);

          fileName = options.template;
          result = await editor.openPatternFromData(new Uint8Array(data), fileName);
        } else {
          const response = await fetch(`/demo/${options.demo}`);
          const data = new Uint8Array(await response.arrayBuffer());

          fileName = options.demo;
          result = await editor.openPatternFromData(data, fileName);
        }

        addOpenedPattern(result.id, ownPatternTitle(result.title) || fileName);
        MetricsService.capturePatternOpened(Pattern.deserialize(result.snapshot), fileName.split(".").pop());

        return result.id;
      } catch (err) {
        if (err instanceof UnsupportedPatternTypeError) {
          confirm.open({
            title: fluent.$t("error"),
            description: fluent.$t("pattern-open-unsupported-type"),
            yesButton: { label: fluent.$t("confirm-ok") },
            noButton: null,
          });
          return;
        }
        throw err;
      } finally {
        loading.value = false;
      }
    }

    /** Opens the pattern so that it is saved back to this file. */
    async function openFile(handle: FileSystemFileHandle) {
      const modified = await lastModified(handle);
      const result = await editor.openPattern(handle);
      addOpenedPattern(result.id, ownPatternTitle(result.title) || handle.name);
      const pattern = openedPatterns.value.find((p) => p.id === result.id);
      if (pattern) pattern.fileModified = modified;
      return result;
    }

    /** Without the handle, the pattern can still be opened, but saving asks for the file. */
    async function projectFileHandle(path: string) {
      try {
        return await getFileHandleByPath(path);
      } catch (error) {
        LoggerService.warn(`Failed to get the handle of the opened file: ${error}`);
        return undefined;
      }
    }

    /** Shows the pattern of the file in the window where it is already open. Returns `false` if there is none. */
    async function showInOtherWindow(handle: FileSystemFileHandle, filePath: string) {
      const opened = await findByFile(await patternsInOtherWindows(), handle, (id) => editor.getFileHandle(id));
      if (!opened) return false;
      await sendWindowRequest("show-pattern", { patternId: opened.id, filePath });
      return true;
    }

    /**
     * Handles opening the file of a pattern which is already open here. Returns the ID of the pattern to show.
     * If something else has changed the file, the pattern is read again, so that saving doesn't bring the old one back.
     * Unsaved changes are never dropped: the user is only warned.
     * @param handle - The just received handle: unlike the remembered one, it can always be read.
     */
    async function reopenPattern(id: string, handle: FileSystemFileHandle): Promise<string> {
      const pattern = openedPatterns.value.find((p) => p.id === id);
      const modified = await lastModified(handle);
      if (!pattern || (modified && modified === pattern.fileModified)) return id;

      if (pattern.dirty) {
        toast.add({
          color: "warning",
          title: fluent.$t("pattern-file-changed", { pattern: pattern.title }),
          duration: 10_000,
        });
        return id;
      }

      // Open the new one first: if the file is broken, the opened pattern stays.
      const result = await openFile(handle);
      await closePattern(id, { force: true });
      return result.id;
    }

    async function createPattern(fabric = new Fabric()) {
      try {
        loading.value = true;

        const result = await editor.createPattern(Fabric.serialize(fabric));

        addOpenedPattern(result.id, result.title);
        MetricsService.capturePatternCreated(fabric);

        return result.id;
      } finally {
        loading.value = false;
      }
    }

    /**
     * Saves the pattern to a file.
     * @param id - The pattern ID to save.
     * @param as - If true, always show the save picker (Save As). A file handle saves the pattern to that file.
     *   Otherwise, a pattern without a file goes to the folder of its collection.
     * @param options.quiet - Don't call the listeners of `onPatternSaved`.
     * @returns `true` if the pattern was saved successfully, `false` if cancelled or failed.
     */
    async function savePattern(id: string, as: boolean | FileSystemFileHandle = false, options?: { quiet?: boolean }) {
      // Saving resets the flag.
      const changed = openedPatterns.value.find((p) => p.id === id)?.dirty ?? false;
      const saved = await writePattern(id, as);
      if (saved && !options?.quiet) await patternSaved.trigger({ id, changed });
      return saved;
    }

    async function writePattern(id: string, as: boolean | FileSystemFileHandle) {
      let handle: FileSystemFileHandle | null = null;
      if (as) {
        handle = as === true ? await pickSaveHandle(id) : as;
        if (!handle) return false;
      }

      try {
        loading.value = true;
        await editor.savePattern(id, handle);
        if (handle) nameTabAfterFile(id, handle);
        MetricsService.capturePatternSaved(handle?.name.split(".").pop());
        return true;
      } catch (err) {
        if (err instanceof NoFileHandleError) {
          loading.value = false;

          const { handle: picked, path } = await pickNewFile(id);
          if (!picked) return false;

          loading.value = true;

          try {
            await editor.savePattern(id, picked);
            nameTabAfterFile(id, picked);
            MetricsService.capturePatternSaved(picked.name.split(".").pop());
            if (path) toast.add({ color: "success", duration: 6000, title: fluent.$t("pattern-saved-to", { path }) });
            return true;
          } catch {
            toast.add({ color: "error", title: fluent.$t("pattern-save-failure"), duration: 3000 });
            return false;
          }
        }

        if (err instanceof UnsupportedPatternTypeError) {
          confirm.open({
            title: fluent.$t("error"),
            description: fluent.$t("pattern-save-unsupported-type"),
            yesButton: { label: fluent.$t("confirm-ok") },
            noButton: null,
          });
        } else {
          toast.add({
            color: "error",
            title: fluent.$t("pattern-save-failure"),
            duration: 3000,
          });
        }

        return false;
      } finally {
        loading.value = false;
      }
    }

    /**
     * The `.embproj` file of the pattern. `undefined` if it isn't saved yet, or its file is of another format,
     * which doesn't keep everything about the pattern.
     */
    async function getProjectFile(id: string): Promise<FileSystemFileHandle | undefined> {
      const handle = await editor.getFileHandle(id);
      return handle && isProjectFile(handle.name) ? handle : undefined;
    }

    /** A pattern without its own title is shown under the name of its file, the same as when it is opened. */
    function nameTabAfterFile(id: string, handle: FileSystemFileHandle) {
      const pattern = openedPatterns.value.find((p) => p.id === id);
      if (pattern && isStandInTitle(pattern.title)) pattern.title = handle.name;
    }

    /** Chooses the file for a pattern which has none: in the folder of its collection, or anywhere. */
    async function pickNewFile(id: string): Promise<{ handle: FileSystemFileHandle | null; path?: string }> {
      if (filePicker.canPickDirectory) {
        const choice = await modals.saveToCollectionModal.open({ patternId: id }).result;
        if (!choice) return { handle: null };
        if (choice !== "elsewhere") return choice;
      }
      return { handle: await pickSaveHandle(id) };
    }

    function pickSaveHandle(id: string) {
      const pattern = openedPatterns.value.find((p) => p.id === id);
      const suggestedName = `${stripPatternExtension(pattern?.title ?? "pattern")}.embproj`;
      return filePicker.save({
        suggestedName,
        types: filePicker.filters.embproj,
        id: filePicker.ids.pattern,
      });
    }

    async function closePattern(id: string, options?: { force?: boolean }) {
      try {
        loading.value = true;

        await editor.closePattern(id, options?.force ?? false);

        removeOpenedPattern(id);
        MetricsService.capturePatternClosed();

        if (currentPatternId.value === id) {
          currentPatternId.value = openedPatterns.value[0]?.id;
        }
      } catch (err) {
        if (err instanceof UnsavedChangesError) {
          const pattern = openedPatterns.value.find((p) => p.id === id)!;

          const accepted = await confirm.open(fluent.$ta("unsaved-changes", { pattern: pattern.title })).result;
          if (accepted === undefined) return;
          else if (accepted) {
            const saved = await savePattern(id);
            if (!saved) return;

            await closePattern(id);
          } else {
            await closePattern(id, { force: true });
          }

          return;
        }
        throw err;
      } finally {
        loading.value = false;
      }
    }

    /**
     * Adds patterns that are already persisted in IndexedDB (e.g. handed over from another window) to this window.
     * Their data is restored lazily, with the full history, when the pattern is switched to.
     */
    function adoptPatterns(patterns: { id: string; title: string; dirty?: boolean; fileModified?: number }[]) {
      for (const { id, title, dirty, fileModified } of patterns) {
        addOpenedPattern(id, title);
        const pattern = openedPatterns.value.find((p) => p.id === id);
        if (!pattern) continue;
        if (dirty) pattern.dirty = true;
        if (fileModified) pattern.fileModified = fileModified;
      }
    }

    /**
     * Moves the pattern into a new window.
     * The pattern is dropped from this window's editor without touching its persisted data,
     * so the new window restores it from IndexedDB with unsaved changes and history.
     */
    async function moveToNewWindow(id: string) {
      if (!__TAURI__) return;

      const pattern = openedPatterns.value.find((p) => p.id === id);
      if (!pattern) return;
      const { title, dirty, fileModified } = pattern;

      editor.detachPattern(id);
      removeOpenedPattern(id);
      if (currentPatternId.value === id) currentPatternId.value = openedPatterns.value[0]?.id;

      try {
        await openWindow([{ id, title, fileModified }]);
      } catch (err) {
        // Keep the pattern in this window if the new window could not be created.
        adoptPatterns([{ id, title, dirty, fileModified }]);
        currentPatternId.value = id;
        throw err;
      }
    }

    async function exportPattern(id: string, format: string, handle?: FileSystemFileHandle) {
      try {
        loading.value = true;

        const data = await editor.exportPattern(id, format);
        if (handle) {
          const writable = await handle.createWritable();
          // @ts-expect-error `Uint8Array` works just fine here.
          await writable.write(data);
          await writable.close();
        }

        return data;
      } finally {
        loading.value = false;
      }
    }

    // Listen to change/checkpoint events to correctly identify dirty state.
    events.on("app:pattern-changed", (id) => {
      const pattern = openedPatterns.value.find((p) => p.id === id);
      if (pattern) pattern.dirty = true;
    });
    events.on("app:pattern-checkpoint", (id) => {
      const pattern = openedPatterns.value.find((p) => p.id === id);
      if (pattern) pattern.dirty = false;
    });

    // It is emitted for auto-saves too.
    events.on("app:pattern-saved", async (id) => {
      const modified = await lastModified(await editor.getFileHandle(id));
      const pattern = openedPatterns.value.find((p) => p.id === id);
      // If the time is unknown, keep the old one: the file then counts as changed, which is the safe side.
      if (pattern && modified) pattern.fileModified = modified;
    });

    return {
      currentPatternId,
      openedPatterns,
      loading,
      switchPattern,
      updateOpenedPattern,
      loadPattern,
      loadedPatterns,
      getPattern,
      addPattern,
      openPattern,
      createPattern,
      savePattern,
      onPatternSaved: patternSaved.on,
      getProjectFile,
      closePattern,
      adoptPatterns,
      moveToNewWindow,
      exportPattern,
    };
  },
  {
    // Each window keeps its own list of opened patterns (see `utils/windows.ts`).
    persist: { key: patternFilesStorageKey(), pick: ["currentPatternId", "openedPatterns"] },
  },
);
