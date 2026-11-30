import fs from "fs";
import path from "path";
import crypto from "crypto";
import { env } from "../../config/env";
import { ApiError } from "../../utils/ApiError";
import { ALLOWED_MIME_TYPES, StorageFolder } from "./types";
import type { SaveFileInput, SavedFile, StorageDriver } from "./types";

const URL_PREFIX = "/uploads/";

function uploadRoot(): string {
  return path.resolve(env.UPLOAD_DIR);
}

/**
 * Convert a fileId / `/uploads/...` URL / absolute URL pointing at /uploads
 * into an absolute path inside UPLOAD_DIR. Returns null if it is not a local
 * upload or if it would escape UPLOAD_DIR.
 */
export function resolveUploadPath(fileIdOrUrl: string): string | null {
  let rel = fileIdOrUrl.trim();
  if (/^https?:\/\//i.test(rel)) {
    try {
      rel = new URL(rel).pathname;
    } catch {
      return null;
    }
  }
  try {
    rel = decodeURIComponent(rel.split("?")[0].split("#")[0]);
  } catch {
    return null;
  }
  if (rel.startsWith(URL_PREFIX)) rel = rel.slice(URL_PREFIX.length);
  else if (rel.startsWith("/")) return null;
  else if (/^[a-z]+:/i.test(rel)) return null;
  if (!rel || rel.includes("\0")) return null;

  const root = uploadRoot();
  const abs = path.resolve(root, rel);
  if (abs !== root && !abs.startsWith(root + path.sep)) return null;
  if (abs === root) return null;
  return abs;
}

function matchesSignature(buf: Buffer, mimetype: string): boolean {
  switch (mimetype) {
    case "image/jpeg": return buf[0] === 0xff && buf[1] === 0xd8;
    case "image/png": return buf.subarray(0, 4).toString("hex") === "89504e47";
    case "image/gif": return buf.subarray(0, 3).toString("ascii") === "GIF";
    case "image/webp": return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
    case "application/pdf": return buf.subarray(0, 5).toString("ascii") === "%PDF-";
    default: return false;
  }
}

export const localDriver: StorageDriver = {
  async saveFile({ buffer, mimetype, folder }: SaveFileInput): Promise<SavedFile> {
    if (!(StorageFolder as readonly string[]).includes(folder)) {
      throw new ApiError(400, "Invalid upload folder");
    }
    const ext = ALLOWED_MIME_TYPES[mimetype];
    if (!ext) throw new ApiError(400, `Unsupported file type: ${mimetype}`);
    if (!buffer || buffer.length === 0) throw new ApiError(400, "Empty file");

    if (!matchesSignature(buffer, mimetype)) {
      throw new ApiError(400, "File content does not match its declared type");
    }

    const now = new Date();
    const yyyy = String(now.getUTCFullYear());
    const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
    const relative = `${folder}/${yyyy}/${mm}/${crypto.randomUUID()}${ext}`;
    const abs = path.join(uploadRoot(), relative);

    await fs.promises.mkdir(path.dirname(abs), { recursive: true });
    const tmp = `${abs}.${process.pid}.tmp`;
    try {
      await fs.promises.writeFile(tmp, buffer, { mode: 0o644 });
      await fs.promises.rename(tmp, abs);
    } catch (err) {
      await fs.promises.unlink(tmp).catch(() => undefined);
      throw err;
    }

    const fileId = `${URL_PREFIX}${relative}`;
    return { url: fileId, fileId };
  },

  async deleteFile(fileIdOrUrl: string): Promise<void> {
    const abs = resolveUploadPath(fileIdOrUrl);
    if (!abs) return; // legacy remote URL or path outside UPLOAD_DIR: refuse silently
    try {
      await fs.promises.unlink(abs);
    } catch (err: any) {
      if (err?.code !== "ENOENT") throw err;
    }
  },
};

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

/** Read a local upload from disk as a base64 data URI (for puppeteer PDFs). */
export function readLocalUploadAsDataUri(urlOrPath: string): string | null {
  const abs = resolveUploadPath(urlOrPath);
  if (!abs) return null;
  const mime = MIME_BY_EXT[path.extname(abs).toLowerCase()];
  if (!mime) return null;
  try {
    return `data:${mime};base64,${fs.readFileSync(abs).toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * Replace local upload references (`src="/uploads/..."`, `url(/uploads/...)`,
 * or absolute URLs whose path starts with /uploads/) in HTML with data URIs, so
 * a data:-URL page rendered by puppeteer can display them.
 */
export function inlineLocalUploads(html: string): string {
  const re = /((?:https?:\/\/[^\s"'()<>\/]+)?\/uploads\/[^\s"'()<>]+)/g;
  return html.replace(re, (match) => readLocalUploadAsDataUri(match) ?? match);
}
