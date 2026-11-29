import { ApiError } from "../../utils/ApiError";
import type { SaveFileInput, SavedFile, StorageDriver } from "./types";

const API_BASE = "https://api.imagekit.io/v1/files";

function authHeader(): string {
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!privateKey) {
    throw new ApiError(500, "ImageKit private key is not configured in backend .env file");
  }
  return `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`;
}

export const imagekitDriver: StorageDriver = {
  async saveFile({ buffer, originalName, mimetype, folder }: SaveFileInput): Promise<SavedFile> {
    const fileName = originalName || `upload_${Date.now()}`;
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(buffer)], { type: mimetype }), fileName);
    form.append("fileName", fileName);
    form.append("folder", `/${folder}`);
    form.append("useUniqueFileName", "true");

    let response: Response;
    try {
      response = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
        method: "POST",
        headers: { Authorization: authHeader() },
        body: form,
      });
    } catch (err: any) {
      console.error("ImageKit upload error:", err);
      throw new ApiError(500, err?.message || "Failed to upload file to ImageKit");
    }
    if (!response.ok) {
      console.error("ImageKit upload error response:", await response.text());
      throw new ApiError(500, `ImageKit upload failed: ${response.statusText}`);
    }
    const result = (await response.json()) as { url: string; fileId: string };
    return { url: result.url, fileId: result.fileId };
  },

  async deleteFile(fileId: string): Promise<void> {
    // Only ImageKit fileIds can be deleted; local paths / URLs are ignored.
    if (!fileId || fileId.startsWith("/") || /^https?:/i.test(fileId)) return;
    const res = await fetch(`${API_BASE}/${encodeURIComponent(fileId)}`, {
      method: "DELETE",
      headers: { Authorization: authHeader() },
    });
    if (!res.ok && res.status !== 404) {
      console.error("ImageKit delete failed:", res.status, res.statusText);
    }
  },
};
