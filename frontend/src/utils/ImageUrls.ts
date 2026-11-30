/**
 * Resolve a stored image/file reference to something usable in src/href.
 *  - absolute (http/https/protocol-relative), blob: and data: URLs are returned as-is
 *    (covers legacy ImageKit URLs)
 *  - relative paths such as `/uploads/products/...` are prefixed with VITE_IMAGE_URL,
 *    or left same-origin when it is empty (production: nginx serves /uploads).
 */
export const getImageUrl = (path?: string | null): string => {
    if (!path) return "";
    const p = path.trim();
    if (!p) return "";

    if (/^(https?:)?\/\//i.test(p) || /^(blob|data):/i.test(p)) {
        return p;
    }

    const base = ((import.meta.env.VITE_IMAGE_URL as string | undefined) || "").replace(/\/+$/, "");
    return `${base}${p.startsWith("/") ? "" : "/"}${p}`;
};
