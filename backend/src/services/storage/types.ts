export const StorageFolder = [
  "products",
  "company-logos",
  "employees",
  "suppliers",
  "invoices",
  "cheques",
] as const;
export type StorageFolder = (typeof StorageFolder)[number];

/** mimetype -> file extension. SVG intentionally excluded (XSS risk). */
export const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
};

export interface SaveFileInput {
  buffer: Buffer;
  originalName?: string;
  mimetype: string;
  folder: StorageFolder;
}

export interface SavedFile {
  /** URL to store in the DB. Relative (`/uploads/...`) for the local driver. */
  url: string;
  /** Identifier to pass to deleteFile. Relative path (local) or ImageKit fileId. */
  fileId: string;
}

export interface StorageDriver {
  saveFile(input: SaveFileInput): Promise<SavedFile>;
  deleteFile(fileIdOrUrl: string): Promise<void>;
}
