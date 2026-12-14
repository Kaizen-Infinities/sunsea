import { useEffect, useRef } from "react";
import { FKEY_EVENTS } from "./useGlobalShortcuts";

/** Config for F9 "delete focused grid row" on spreadsheet-style voucher grids. */
interface GridDeleteRowConfig {
  /** Row-state setter for the grid. */
  setRows: React.Dispatch<React.SetStateAction<any[]>>;
  /** Factory for a fresh empty row (index arg is optional). */
  makeEmptyRow: (idx: number) => any;
  /** Ordered cell field names; the first is re-focused after a delete. */
  cellFields: readonly string[];
  /** Focus a specific cell: focusCell(rowIndex, field). */
  focusCell: (rowIdx: number, field: any) => void;
}

interface FormShortcutOptions {
  /** F2 — called when user presses Save.
   *  If omitted, the hook auto-clicks the first [type="submit"] button in the DOM. */
  onSave?: () => void;
  /** F8 — called when user presses Delete/Remove. */
  onDelete?: () => void;
  /**
   * Auto-focus the input with this `name=""` attribute on mount. Matches the
   * Busy "cursor is always ready" convention so operators can start typing
   * immediately (e.g. `autoFocusField: "date"` on voucher Add pages).
   *
   * All accounts Add/Edit pages should pass this so first-field focus is
   * centralised — future tweaks (delay tuning, retry-until-mounted, etc.)
   * live in ONE place instead of dozens of per-page useEffects.
   */
  autoFocusField?: string;
  /**
   * F9 — delete the focused spreadsheet-grid row (Busy-style). Provide the
   * grid's row-state setter, empty-row factory, ordered cell fields and the
   * focusCell helper; the hook finds the focused row from its
   * `[data-cell="<row>-<field>"]` attribute, removes it, appends a fresh
   * trailing row (so the working-row count stays stable), and re-focuses the
   * first cell of the row that shifted up. F9 is a no-op when focus is not
   * inside a grid cell (e.g. the Date field) — matching Busy.
   */
  gridDeleteRow?: GridDeleteRowConfig;
}

/**
 * useFormShortcuts
 *
 * Drop this into ANY Create / Edit form page. It listens for the window-level
 * CustomEvents fired by useGlobalShortcuts and routes them to the form's own
 * handlers.
 *
 * Usage (minimum):
 *   useFormShortcuts({});          // F2 auto-clicks the submit button
 *
 * Usage (with delete):
 *   useFormShortcuts({ onDelete: () => setShowDeleteModal(true) });
 *
 * Usage (with F9 delete-row on a voucher grid):
 *   useFormShortcuts({ autoFocusField: "date",
 *     gridDeleteRow: { setRows, makeEmptyRow, cellFields: CELL_FIELDS, focusCell } });
 */
export function useFormShortcuts({ onSave, onDelete, autoFocusField, gridDeleteRow }: FormShortcutOptions = {}) {
  // Keep stable refs so event listeners never become stale
  const onSaveRef   = useRef(onSave);
  const onDeleteRef = useRef(onDelete);
  const gridDeleteRef = useRef(gridDeleteRow);

  useEffect(() => { onSaveRef.current   = onSave;   }, [onSave]);
  useEffect(() => { onDeleteRef.current = onDelete; }, [onDelete]);
  useEffect(() => { gridDeleteRef.current = gridDeleteRow; }, [gridDeleteRow]);

  // Auto-focus the first field on mount. Uses two rAFs so date-picker /
  // select components that mount their inner <input> a beat late (after
  // their own initial render commit) still get focused correctly. Ignored
  // if the caller didn't ask for it — pages keep total control.
  useEffect(() => {
    if (!autoFocusField) return;
    let cancelled = false;
    const focus = () => {
      if (cancelled) return;
      const el = document.querySelector<HTMLInputElement>(
        `input[name="${autoFocusField}"]:not([disabled])`
      );
      if (el) {
        el.focus();
        // Select existing text so the operator can overwrite immediately.
        try { el.select(); } catch { /* not a text input */ }
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(focus));
    return () => { cancelled = true; };
  }, [autoFocusField]);

  useEffect(() => {
    // F2 → Save
    const handleSave = () => {
      if (onSaveRef.current) {
        onSaveRef.current();
      } else {
        // Fallback: click the first visible submit button on the page
        const btn = document.querySelector<HTMLButtonElement>(
          "button[type='submit']:not([disabled]), [data-submit-btn]:not([disabled])"
        );
        btn?.click();
      }
    };

    // F8 → Delete
    const handleDelete = () => {
      onDeleteRef.current?.();
    };

    // F9 → delete the focused spreadsheet-grid row (if the page opted in).
    const handleDeleteRow = () => {
      const cfg = gridDeleteRef.current;
      if (!cfg) return;
      const activeEl = document.activeElement as HTMLElement | null;
      const cell = activeEl?.closest("[data-cell]") as HTMLElement | null;
      if (!cell) return; // focus isn't in a grid cell → ignore (e.g. Date field)
      const rowIdx = parseInt(cell.getAttribute("data-cell")?.split("-")[0] ?? "", 10);
      if (Number.isNaN(rowIdx) || rowIdx < 0) return;
      const { setRows, makeEmptyRow, cellFields, focusCell } = cfg;
      setRows((prev: any[]) => {
        if (rowIdx >= prev.length) return prev;
        const next = prev.filter((_, i) => i !== rowIdx);
        // Append a fresh trailing row so the working-row count stays stable.
        next.push(makeEmptyRow(next.length));
        const focusAt = Math.min(rowIdx, next.length - 1);
        // Defer focus until after React commits the new row order.
        setTimeout(() => focusCell(focusAt, cellFields[0]), 30);
        return next;
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e as any).__fkeyHandled) return;
      if (e.key === "F2") {
        e.preventDefault();
        e.stopPropagation();
        handleSave();
      } else if (e.key === "F8") {
        e.preventDefault();
        e.stopPropagation();
        handleDelete();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener(FKEY_EVENTS.SAVE,       handleSave);
    window.addEventListener(FKEY_EVENTS.DELETE,     handleDelete);
    // F9 comes through only as the DELETE_ROW CustomEvent (the global handler
    // owns the raw keypress), so listening here alone avoids double-firing.
    window.addEventListener(FKEY_EVENTS.DELETE_ROW, handleDeleteRow);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(FKEY_EVENTS.SAVE,       handleSave);
      window.removeEventListener(FKEY_EVENTS.DELETE,     handleDelete);
      window.removeEventListener(FKEY_EVENTS.DELETE_ROW, handleDeleteRow);
    };
  }, []); // empty — refs are always current
}
