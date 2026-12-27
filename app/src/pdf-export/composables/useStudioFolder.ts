import { useConfirm, useToast } from "@embroiderly/ui";

import { useFilePicker, useI18n } from "~/composables/";

import { findKnownFolder, findParentFolder, openStudioFolder, rememberFolder } from "../lib/studio/files.ts";
import { STUDIO_FOLDER_NAME } from "../lib/studio/index.ts";

/**
 * Finds the `Export` folder next to a pattern file.
 * A file doesn't tell its folder, so the user chooses the folder once (or a common one for many patterns),
 * and the app remembers it.
 */
export function useStudioFolder() {
  const { fluent } = useI18n();
  const confirm = useConfirm();
  const toast = useToast();
  const filePicker = useFilePicker();

  /** The name is for the user, to find the files. */
  async function openExport(patternFolder: FileSystemDirectoryHandle) {
    return { folder: await openStudioFolder(patternFolder), name: `${patternFolder.name} › ${STUDIO_FOLDER_NAME}` };
  }

  /** Returns `undefined` if the user has cancelled or chosen a folder without the file. */
  async function open(
    file: FileSystemFileHandle,
  ): Promise<{ folder: FileSystemDirectoryHandle; name: string } | undefined> {
    const known = await findKnownFolder(file);
    if (known) return openExport(known);

    // The browser opens the picker only right after a click, and this one also explains what to choose.
    if (!(await confirm.open(fluent.$ta("pdf-export-studio-folder", { file: file.name })).result)) return undefined;
    const chosen = await filePicker.directory({ startIn: file });
    if (!chosen) return undefined;

    const folder = await findParentFolder(chosen, file);
    if (!folder) {
      const message = fluent.$ta("pdf-export-studio-wrong-folder", { file: file.name, folder: chosen.name });
      toast.add({ color: "error", duration: 8000, ...message });
      return undefined;
    }
    await rememberFolder(chosen);
    return openExport(folder);
  }

  return { open };
}
