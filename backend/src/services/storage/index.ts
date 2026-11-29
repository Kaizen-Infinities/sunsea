import { env } from "../../config/env";
import { localDriver } from "./local.driver";
import { imagekitDriver } from "./imagekit.driver";
import type { SaveFileInput, SavedFile, StorageDriver } from "./types";

export type { SaveFileInput, SavedFile, StorageDriver } from "./types";
export { ALLOWED_MIME_TYPES, StorageFolder } from "./types";
export { resolveUploadPath, inlineLocalUploads, readLocalUploadAsDataUri } from "./local.driver";

function getDriver(): StorageDriver {
  return env.STORAGE_DRIVER === "imagekit" ? imagekitDriver : localDriver;
}

/** Persist a file and return its URL (relative `/uploads/...` for local) and fileId. */
export function saveFile(input: SaveFileInput): Promise<SavedFile> {
  return getDriver().saveFile(input);
}

/**
 * Delete a previously stored file by fileId or URL. Never throws for missing files.
 * Legacy ImageKit URLs / unknown values are ignored by the local driver.
 */
export function deleteFile(fileIdOrUrl: string | null | undefined): Promise<void> {
  if (!fileIdOrUrl) return Promise.resolve();
  return getDriver().deleteFile(fileIdOrUrl);
}
