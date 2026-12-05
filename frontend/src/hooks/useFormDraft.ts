import { useCallback, useEffect, useRef, useState } from "react";

interface UseFormDraftOptions<T> {
  /** Unique sessionStorage key for this form. */
  storageKey: string;
  /** When false (e.g. edit mode) the hook is fully inert — no read, no write. */
  enabled: boolean;
  /** Current serializable snapshot of the form; recomputed each render. */
  snapshot: T;
  /**
   * When true, skip restoring and drop any stale draft (e.g. a fresh preselect
   * is seeding the form). Autosave of the new data still happens afterwards.
   */
  skipRestore?: boolean;
  /** Debounce (ms) for autosave writes. Default 500. */
  debounceMs?: number;
}

/**
 * Persists an in-progress form to sessionStorage so it survives the component
 * unmounting (navigating away, e.g. Ctrl+L to the ledger) and an accidental
 * refresh. The stored draft is read ONCE synchronously on first render (before
 * any autosave can run) and exposed as `pendingDraft`; the consumer applies it
 * when its async data is ready, then calls `markRestored()` to enable autosave.
 * Call `clearDraft()` on successful submit / explicit clear.
 */
export function useFormDraft<T>({
  storageKey,
  enabled,
  snapshot,
  skipRestore = false,
  debounceMs = 500,
}: UseFormDraftOptions<T>) {
  // Read (or drop) the stored draft exactly once, synchronously, before the
  // first autosave effect can fire — prevents the empty initial snapshot from
  // clobbering a saved draft.
  const pendingDraftRef = useRef<T | null>(null);
  const readOnceRef = useRef(false);
  if (!readOnceRef.current) {
    readOnceRef.current = true;
    if (enabled) {
      try {
        if (skipRestore) {
          sessionStorage.removeItem(storageKey);
        } else {
          const raw = sessionStorage.getItem(storageKey);
          pendingDraftRef.current = raw ? (JSON.parse(raw) as T) : null;
        }
      } catch {
        pendingDraftRef.current = null;
      }
    }
  }

  const [restored, setRestored] = useState(false);

  const markRestored = useCallback(() => setRestored(true), []);

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
  }, [storageKey]);

  // Autosave — only after the consumer signals restore is complete, so a
  // restored/edited snapshot (never the empty initial one) is what gets stored.
  useEffect(() => {
    if (!enabled || !restored) return;
    const h = setTimeout(() => {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(snapshot));
      } catch {
        /* quota / serialization — ignore */
      }
    }, debounceMs);
    return () => clearTimeout(h);
  }, [enabled, restored, storageKey, debounceMs, snapshot]);

  return { pendingDraft: pendingDraftRef.current, markRestored, clearDraft };
}
