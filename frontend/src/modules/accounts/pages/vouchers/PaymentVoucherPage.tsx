import { formatDate } from "../../../../utils/dateUtils";
import React, { useCallback, useEffect, useState, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { FaMoneyBillWave, FaPlus, FaSync, FaFilter } from "react-icons/fa";
import { toast } from "react-toastify";
import { voucherService, displayVoucherNo, type Voucher } from "../../../../services/voucherService";
import { useListCache } from "../../../../hooks/useListCache";
import { usePageShortcuts } from "../../../../hooks/usePageShortcuts";
import DatePickerCalendar, { smartParseDate, formatLocalDate } from "../../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import { formatAmount } from "../../../../utils/pricingUtils";
import { triggerSafeBack } from "../../../../providers/NavigationHistoryProvider";

// Busy-style filter options shown BEFORE the list opens. Kept as its own
// piece of state so the operator can re-open the panel with "Change Filters".
interface FilterOptions {
  voucherSeries: string;
  startDate: string;
  endDate: string;
  accountShownBy: "Name" | "Code";
  showNarration: boolean;
  showAmount: boolean;
  showPaidFrom: boolean;
}

const todayIso = () => new Date().toISOString().split("T")[0];

// Busy behaviour: List of Payment Vouchers opens with both Starting and
// Ending Date pre-filled to today. Operator hits F2 to see just today's
// entries; they widen the range only if they need history.
const defaultFilters = (): FilterOptions => ({
  voucherSeries: "Main",
  startDate: todayIso(),
  endDate: todayIso(),
  accountShownBy: "Name",
  showNarration: true,
  showAmount: true,
  showPaidFrom: true,
});

const PaymentVoucherPage: React.FC = () => {
  const navigate = useNavigate();

  // Applied filters drive the actual data fetch; pending filters live inside
  // the panel until OK is pressed.
  const [applied, setApplied] = useState<FilterOptions>(() => defaultFilters());
  const [pending, setPending] = useState<FilterOptions>(() => defaultFilters());
  // Modal-as-page: persist last view (panel / table) per session so
  // returning to the page from a voucher edit lands on the table,
  // but fresh navigation to "List" opens the filter dialog.
  const [panelOpen, setPanelOpen] = useState<boolean>(() => {
    try {
      if (sessionStorage.getItem("sunsea:payment:fromEdit") === "true") {
        sessionStorage.removeItem("sunsea:payment:fromEdit");
        return false;
      }
      return true;
    } catch {
      return true;
    }
  });
  const [selectedRow, setSelectedRow] = useState<number | null>(null);

  // Active column for cell-level nav via ← / →.
  // Columns are dynamic: 0=Date, 1=Vch/Bill No, [Mode if showPaidFrom],
  //                      then Account, [Amount if showAmount], [Narration if showNarration]
  const [colIdx, setColIdx] = useState<number>(0);
  const colCount = useMemo(() => {
    return 3 // Date + Vch + Account (always shown)
      + (applied.showPaidFrom ? 1 : 0)
      + (applied.showAmount ? 1 : 0)
      + (applied.showNarration ? 1 : 0);
  }, [applied.showPaidFrom, applied.showAmount, applied.showNarration]);
  // Clamp column when toggles change
  useEffect(() => {
    if (colIdx > colCount - 1) setColIdx(colCount - 1);
  }, [colCount, colIdx]);

  // Modal nav stack — Esc walks: table → panel → navigate away.
  // Uses refs so the listener registers once (no stale-closure race).
  const panelOpenRef = useRef(panelOpen);
  const pendingRef = useRef(pending);
  const appliedRef = useRef(applied);
  useEffect(() => { panelOpenRef.current = panelOpen; }, [panelOpen]);
  useEffect(() => { pendingRef.current = pending; }, [pending]);
  useEffect(() => { appliedRef.current = applied; }, [applied]);

  const commitFilters = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    let startVal = pendingRef.current.startDate;
    let endVal = pendingRef.current.endDate;

    const startInput = document.querySelector<HTMLInputElement>('input[name="startDate"]');
    if (startInput?.value) {
      const parsed = smartParseDate(startInput.value, new Date());
      if (parsed) startVal = formatLocalDate(parsed);
    }

    const endInput = document.querySelector<HTMLInputElement>('input[name="endDate"]');
    if (endInput?.value) {
      const parsed = smartParseDate(endInput.value, new Date());
      if (parsed) endVal = formatLocalDate(parsed);
    }

    const nextFilters: FilterOptions = {
      ...pendingRef.current,
      startDate: startVal,
      endDate: endVal,
    };

    setApplied(nextFilters);
    setPanelOpen(false);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        e.stopPropagation();
        if (panelOpenRef.current) {
          commitFilters();
        } else {
          setPending({ ...appliedRef.current });
          setPanelOpen(true);
        }
        return;
      }
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      // Filter panel open Esc → walk back one page in history.
      // Table view Esc → re-open the filter panel with current filters pre-loaded.
      if (panelOpenRef.current) {
        triggerSafeBack();
      } else {
        setPending({ ...appliedRef.current });
        setPanelOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commitFilters, navigate]);

  const cacheKey = `accounts:payment-vouchers:${applied.startDate}:${applied.endDate}`;

  const fetcher = useCallback(
    async (_signal: AbortSignal) => {
      try {
        const res = await voucherService.fetchVouchers({
          type: "PAYMENT",
          startDate: applied.startDate || undefined,
          endDate: applied.endDate || undefined,
          page: 1,
          limit: 10000,
        });
        return { data: res.vouchers || [], total: res.total || res.vouchers?.length || 0 };
      } catch (err: any) {
        toast.error(err?.message || "Failed to load payment vouchers");
        throw err;
      }
    },
    [applied.startDate, applied.endDate]
  );

  const { data: vouchers, total, loading, refreshing, refresh } = useListCache<Voucher>({
    cacheKey,
    socketModule: "voucher",
    fetcher,
  });
// F5 = refresh (centralised via usePageShortcuts).  usePageShortcuts({ onRefresh: refresh });

  // Busy-style auto-select the first row so Enter immediately opens the
  // Modify page even without a click. Keeps the selection valid on refresh.
  useEffect(() => {
    if (panelOpen) return;
    if (vouchers.length === 0) {
      setSelectedRow(null);
      return;
    }
    if (selectedRow == null || !vouchers.some((v) => v.id === selectedRow)) {
      setSelectedRow(vouchers[0].id);
    }
  }, [vouchers, panelOpen, selectedRow]);

  // Keep the highlighted row visible — minimum scroll, no smooth animation.
  useEffect(() => {
    if (selectedRow == null) return;
    const el = document.querySelector<HTMLElement>(`[data-pay-row="${selectedRow}"]`);
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [selectedRow]);

  const seriesInputRef = useRef<HTMLInputElement>(null);

  // Auto-focus Voucher Series when filter panel is opened
  useEffect(() => {
    if (panelOpen) {
      const timer = setTimeout(() => {
        if (seriesInputRef.current) {
          seriesInputRef.current.focus();
          seriesInputRef.current.select();
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [panelOpen]);

  // Keyboard navigation on the list:
  //   ↑ / ↓         move selection between vouchers
  //   Home / End    jump to first / last voucher
  //   PgUp / PgDn   jump 10 rows
  //   Enter         open Modify page (with router-state preload)
  //   Insert / Alt+A navigate to Add Payment Voucher
  useEffect(() => {
    if (panelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "Insert" || (e.altKey && (e.key === "a" || e.key === "A"))) {
        e.preventDefault();
        navigate("/accounts/payment-voucher/add");
        return;
      }

      if (vouchers.length === 0) return;
      const idx = selectedRow != null ? vouchers.findIndex((v) => v.id === selectedRow) : -1;

      if (e.key === "Enter" && selectedRow != null) {
        e.preventDefault();
        const v = vouchers.find((x) => x.id === selectedRow);
        if (v) {
          sessionStorage.setItem("sunsea:payment:fromEdit", "true");
          navigate(`/accounts/payment-voucher/edit/${selectedRow}`, { state: { voucher: v } });
        }
        return;
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = vouchers[Math.min(idx + 1, vouchers.length - 1)];
        if (next) setSelectedRow(next.id);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev = vouchers[Math.max(idx - 1, 0)];
        if (prev) setSelectedRow(prev.id);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setColIdx((c) => Math.min(c + 1, colCount - 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setColIdx((c) => Math.max(c - 1, 0));
      } else if (e.key === "Home") {
        e.preventDefault();
        if (e.ctrlKey) setSelectedRow(vouchers[0].id);
        setColIdx(0);
      } else if (e.key === "End") {
        e.preventDefault();
        if (e.ctrlKey) setSelectedRow(vouchers[vouchers.length - 1].id);
        setColIdx(colCount - 1);
      } else if (e.key === "PageDown") {
        e.preventDefault();
        const start = idx < 0 ? 0 : idx;
        setSelectedRow(vouchers[Math.min(start + 10, vouchers.length - 1)].id);
      } else if (e.key === "PageUp") {
        e.preventDefault();
        const start = idx < 0 ? 0 : idx;
        setSelectedRow(vouchers[Math.max(start - 10, 0)].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelOpen, selectedRow, vouchers, navigate, colCount]);

  // Sum of all voucher totals — memoised to avoid re-summing on unrelated
  // renders. MUST live above the early return below so hook order is stable
  // between the "filter panel" and "list" branches.
  const grandTotal = useMemo(
    () =>
      vouchers.reduce(
        (s, v) => s + v.items.reduce((si, i) => si + Number(i.debitAmount || 0), 0),
        0
      ),
    [vouchers]
  );

  // Helper for arrow navigation between fields in the filter dialog
  const handleFilterKeyDown = (e: React.KeyboardEvent<HTMLElement>, currentField: string) => {
    const isForward = e.key === "Enter" || e.key === "ArrowDown";
    const isBackward = e.key === "ArrowUp" || e.key === "ArrowLeft";

    if (!isForward && !isBackward) return;

    e.preventDefault();
    const formFields = [
      "voucherSeries",
      "startDate",
      "endDate",
      "accountShownBy",
      "toggle-showPaidFrom",
      "toggle-showNarration",
      "toggle-showAmount",
      "filter-ok-btn",
    ];

    const currentIdx = formFields.indexOf(currentField);
    const targetIdx = isForward ? currentIdx + 1 : currentIdx - 1;

    if (targetIdx >= 0 && targetIdx < formFields.length) {
      const targetEl = document.querySelector<HTMLElement>(`[data-filter-id="${formFields[targetIdx]}"]`);
      if (targetEl) {
        const inputInside = targetEl.tagName === "INPUT" || targetEl.tagName === "SELECT" || targetEl.tagName === "BUTTON"
          ? targetEl
          : targetEl.querySelector<HTMLElement>("input, select, button");
        const elToFocus = inputInside || targetEl;
        elToFocus.focus();
        if (elToFocus instanceof HTMLInputElement && elToFocus.select) elToFocus.select();
      }
    }
  };

  // ────── Busy-style pre-list filter dialog ──────
  // `data-escape-guarded` opts out of the global Esc→back shortcut so
  // our own handler walks table → panel → back.
  if (panelOpen) {
    return (
      <div data-escape-guarded className="p-3">
        <div className="w-full lg:w-[420px]">
          <div className="bg-card border border-line rounded-md overflow-hidden shadow-sm">
            <div className="bg-red-600/90 text-white text-[13px] font-bold uppercase tracking-wide text-center py-1 border-b border-line">
              List of Payment Vouchers
            </div>
            <div className="p-4 space-y-2.5 text-[13px]">
              <FilterRow label="Voucher Series">
                <input
                  ref={seriesInputRef}
                  data-filter-id="voucherSeries"
                  type="text"
                  value={pending.voucherSeries}
                  onChange={(e) => setPending({ ...pending, voucherSeries: e.target.value })}
                  onKeyDown={(e) => handleFilterKeyDown(e, "voucherSeries")}
                  className="w-full px-2 py-1 border border-line bg-card rounded text-[13px] text-ink focus:ring-1 focus:ring-red-500/40 focus:border-red-500 focus:outline-none"
                />
              </FilterRow>

              <FilterRow label="Starting Date">
                <div data-filter-id="startDate">
                  <DatePickerCalendar
                    name="startDate"
                    value={pending.startDate}
                    onChange={(e) => setPending({ ...pending, startDate: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
                        handleFilterKeyDown(e, "startDate");
                      } else if (e.key === "ArrowDown" || e.key === "Enter") {
                        handleFilterKeyDown(e, "startDate");
                      }
                    }}
                  />
                </div>
              </FilterRow>

              <FilterRow label="Ending Date">
                <div data-filter-id="endDate">
                  <DatePickerCalendar
                    name="endDate"
                    value={pending.endDate}
                    onChange={(e) => setPending({ ...pending, endDate: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
                        handleFilterKeyDown(e, "endDate");
                      } else if (e.key === "ArrowDown" || e.key === "Enter") {
                        handleFilterKeyDown(e, "endDate");
                      }
                    }}
                  />
                </div>
              </FilterRow>

              <FilterRow label="Account shown by">
                <select
                  data-filter-id="accountShownBy"
                  value={pending.accountShownBy}
                  onChange={(e) => setPending({ ...pending, accountShownBy: e.target.value as "Name" | "Code" })}
                  onKeyDown={(e) => handleFilterKeyDown(e, "accountShownBy")}
                  className="w-full px-2 py-1 border border-line bg-card rounded text-[13px] text-ink focus:ring-1 focus:ring-red-500/40 focus:border-red-500 focus:outline-none"
                >
                  <option value="Name">Name</option>
                  <option value="Code">Code</option>
                </select>
              </FilterRow>

              <ToggleRow
                id="toggle-showPaidFrom"
                label="Show Paid From?"
                value={pending.showPaidFrom}
                onChange={(v) => setPending({ ...pending, showPaidFrom: v })}
                onNavigateDown={(e) => handleFilterKeyDown(e, "toggle-showPaidFrom")}
                onNavigateUp={(e) => handleFilterKeyDown(e, "toggle-showPaidFrom")}
              />
              <ToggleRow
                id="toggle-showNarration"
                label="Show Short Narration?"
                value={pending.showNarration}
                onChange={(v) => setPending({ ...pending, showNarration: v })}
                onNavigateDown={(e) => handleFilterKeyDown(e, "toggle-showNarration")}
                onNavigateUp={(e) => handleFilterKeyDown(e, "toggle-showNarration")}
              />
              <ToggleRow
                id="toggle-showAmount"
                label="Show Amount?"
                value={pending.showAmount}
                onChange={(v) => setPending({ ...pending, showAmount: v })}
                onNavigateDown={(e) => handleFilterKeyDown(e, "toggle-showAmount")}
                onNavigateUp={(e) => handleFilterKeyDown(e, "toggle-showAmount")}
              />

              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  data-filter-id="filter-ok-btn"
                  onClick={() => commitFilters()}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp") handleFilterKeyDown(e, "filter-ok-btn");
                  }}
                  className="px-6 py-1 bg-red-600 hover:bg-red-700 text-white rounded font-semibold text-[13px] transition cursor-pointer focus:ring-2 focus:ring-red-400 focus:outline-none"
                >
                  OK (F2)
                </button>
              </div>
              <div className="text-center text-[13px] text-ink-subtle italic pt-1">
                <kbd className="px-1 border border-line rounded bg-card text-[13px]">Esc</kbd> to quit ·
                {" "}<kbd className="px-1 border border-line rounded bg-card text-[13px]">F2</kbd> to submit
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ────── Payment Register (list) — Busy spreadsheet style ──────
  // Column count for footer colSpan (Date + Vch + Mode? + Account = 3 or 4)
  const preAmountCols = 2 + (applied.showPaidFrom ? 1 : 0) + 1;

  return (
    <div data-escape-guarded className="w-full flex-1 flex flex-col min-h-0 p-3 sm:p-5">
      {/* Header bar */}
      <div className="bg-card rounded-md border border-line px-3 py-1.5 flex flex-wrap items-center gap-2 shadow-sm shrink-0">
        <h1 className="text-[13px] font-bold text-ink flex items-center gap-2 mr-2">
          <FaMoneyBillWave className="text-red-500 text-[13px]" /> Payment Register
          {refreshing && <FaSync className="animate-spin text-red-500 text-[13px]" />}
        </h1>
        <span className="text-[13px] text-ink-subtle italic">
          Series: <b className="text-ink">{applied.voucherSeries}</b> · From{" "}
          <b className="text-ink">{formatDate(applied.startDate)}</b> to <b className="text-ink">{formatDate(applied.endDate)}</b>
        </span>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            onClick={() => {
              setPending({ ...applied });
              setPanelOpen(true);
            }}
            className="flex items-center gap-1 px-2 py-1 bg-card-2 hover:bg-line text-ink-muted rounded text-xs font-semibold border border-line cursor-pointer"
            title="Change filters (F2)"
          >
            <FaFilter className="text-[13px]" /> Change Filters <kbd className="ml-1 text-[10px] bg-card border border-line px-1 rounded">F2</kbd>
          </button>
          <button
            onClick={refresh}
            className="flex items-center gap-1 px-2 py-1 bg-card-2 hover:bg-line text-ink-muted rounded text-xs font-semibold border border-line cursor-pointer"
          >
            <FaSync className={refreshing ? "animate-spin text-red-500" : ""} /> Refresh
          </button>
          <button
            onClick={() => navigate("/accounts/payment-voucher/add")}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-semibold transition cursor-pointer"
          >
            <FaPlus className="text-[13px]" /> New Payment
          </button>
        </div>
      </div>

      {/* Spreadsheet-style table — Busy layout: fixed header/footer, only body
         scrolls, empty filler rows fill the visible area when data is sparse. */}
      <div
        className="w-full flex-1 flex flex-col bg-card border border-line rounded-md overflow-hidden shadow-sm min-h-0"
      >
        {vouchers.length === 0 ? (
          <div className="p-8 text-center text-xs text-ink-subtle">
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <FaSync className="animate-spin text-red-500 text-[13px]" />
                Loading payment vouchers…
              </span>
            ) : (
              "No payment vouchers found in this date range."
            )}
          </div>
        ) : (
          <div className="overflow-auto flex-1">
            <table className="w-full text-left text-[13px] text-ink-muted border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-card-2 text-ink uppercase font-bold text-[13px] tracking-wide border-b border-line">
                  <th className="px-2 py-1.5 border-r border-line w-28">Date</th>
                  <th className="px-2 py-1.5 border-r border-line w-24 text-center">Vch/Bill No</th>
                  {applied.showPaidFrom && (
                    <th className="px-2 py-1.5 border-r border-line w-48">Mode</th>
                  )}
                  <th className="px-2 py-1.5 border-r border-line">Account</th>
                  {applied.showAmount && (
                    <th className="px-2 py-1.5 border-r border-line w-32 text-right">Amount (₹)</th>
                  )}
                  {applied.showNarration && <th className="px-2 py-1.5">Narration</th>}
                </tr>
              </thead>
              <tbody>
                {vouchers.map((v, rowIdx) => {
                  const voucherTotal = v.items.reduce(
                    (s, i) => s + Number(i.debitAmount || 0),
                    0
                  );
                  const debitLabel = v.items
                    .map((i) =>
                      applied.accountShownBy === "Code"
                        ? i.debitLedger?.code
                        : i.debitLedger?.name
                    )
                    .filter(Boolean)
                    .join(", ");
                  const creditLabel =
                    applied.accountShownBy === "Code"
                      ? v.items[0]?.creditLedger?.code
                      : v.items[0]?.creditLedger?.name;
                  const isSelected = selectedRow === v.id;
                  // Cell ring — active voucher + active column. Column indices
                  // depend on which optional columns are visible.
                  let cursor = 0;
                  const dateCol = cursor++;
                  const vchCol = cursor++;
                  const modeCol = applied.showPaidFrom ? cursor++ : -1;
                  const accCol = cursor++;
                  const amtCol = applied.showAmount ? cursor++ : -1;
                  const narCol = applied.showNarration ? cursor++ : -1;
                  const ringFor = (col: number) =>
                    isSelected && col >= 0 && colIdx === col
                      ? " bg-primary/15 font-semibold text-ink"
                      : "";
                  const clickFor = (col: number) => (e: React.MouseEvent) => {
                    e.stopPropagation();
                    setSelectedRow(v.id);
                    if (col >= 0) setColIdx(col);
                  };
                  return (
                    <tr
                      key={v.id}
                      data-pay-row={v.id}
                      onClick={() => setSelectedRow(v.id)}
                      onDoubleClick={() => {
                        sessionStorage.setItem("sunsea:payment:fromEdit", "true");
                        navigate(`/accounts/payment-voucher/edit/${v.id}`, {
                          state: { voucher: v },
                        });
                      }}
                      title="Double-click (or Enter with row selected) to modify"
                      className={`border-b border-line-soft/50 cursor-pointer transition-all duration-150 ${
                        isSelected
                          ? "bg-primary/10 text-ink"
                          : "hover:bg-card-2/70 text-ink-muted"
                      }`}
                    >
                      <td onClick={clickFor(dateCol)} className={`px-2 py-1 border-r border-line-soft font-mono text-[13px]${ringFor(dateCol)}`}>
                        {formatDate(v.date)}
                      </td>
                      <td onClick={clickFor(vchCol)} className={`px-2 py-1 border-r border-line-soft font-mono font-semibold text-red-500 text-center${ringFor(vchCol)}`}>
                        {displayVoucherNo(v.voucherNo)}
                      </td>
                      {applied.showPaidFrom && (
                        <td onClick={clickFor(modeCol)} className={`px-2 py-1 border-r border-line-soft text-ink-muted uppercase${ringFor(modeCol)}`}>
                          {creditLabel || "-"}
                        </td>
                      )}
                      <td onClick={clickFor(accCol)} className={`px-2 py-1 border-r border-line-soft font-semibold text-ink uppercase${ringFor(accCol)}`}>
                        {debitLabel || "-"}
                      </td>
                      {applied.showAmount && (
                        <td onClick={clickFor(amtCol)} className={`px-2 py-1 border-r border-line-soft text-right font-mono font-semibold text-ink${ringFor(amtCol)}`}>
                          {formatAmount(voucherTotal)}
                        </td>
                      )}
                      {applied.showNarration && (
                        <td onClick={clickFor(narCol)} className={`px-2 py-1 text-ink-subtle max-w-xs truncate${ringFor(narCol)}`}>
                          {/* "Short Narration" = per-item narration (Busy
                              convention). Join across items so a multi-row
                              payment shows all short narrations, not the
                              voucher-level main narration. Falls back to
                              main narration only when items have none. */}
                          {(() => {
                            const shorts = (v.items || [])
                              .map((i) => (i.narration || "").trim())
                              .filter(Boolean);
                            if (shorts.length > 0) return shorts.join(", ");
                            return v.narration || "-";
                          })()}
                        </td>
                      )}
                    </tr>
                  );
                })}
                {/* Busy-style empty filler rows so the grid always looks full.
                   Number chosen to comfortably fill a typical viewport; if real
                   data exceeds this, the tbody just scrolls further. */}
                {Array.from({ length: Math.max(0, 25 - vouchers.length) }).map((_, i) => (
                  <tr key={`empty-${i}`} className="border-b border-line-soft">
                    <td className="px-2 py-1 border-r border-line-soft">&nbsp;</td>
                    <td className="px-2 py-1 border-r border-line-soft"></td>
                    {applied.showPaidFrom && (
                      <td className="px-2 py-1 border-r border-line-soft"></td>
                    )}
                    <td className="px-2 py-1 border-r border-line-soft"></td>
                    {applied.showAmount && (
                      <td className="px-2 py-1 border-r border-line-soft"></td>
                    )}
                    {applied.showNarration && <td className="px-2 py-1"></td>}
                  </tr>
                ))}
              </tbody>
              {applied.showAmount && (
                <tfoot className="sticky bottom-0 z-10 bg-card-2 border-t-2 border-line">
                  <tr>
                    <td
                      colSpan={preAmountCols}
                      className="px-2 py-1.5 text-right text-[13px] font-bold text-ink uppercase tracking-wide border-r border-line"
                    >
                      Page Total ({vouchers.length})
                    </td>
                    <td className="px-2 py-1.5 text-right font-bold text-[13px] text-ink font-mono border-r border-line">
                      {formatAmount(grandTotal)}
                    </td>
                    {applied.showNarration && <td></td>}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* Busy-style status bar */}
        <div className="border-t border-line bg-card-2/60 px-3 py-1 flex items-center justify-between text-[13px] font-mono text-ink-subtle shrink-0">
          <div className="flex gap-4">
            <span>
              Entry No: <b className="text-ink">{vouchers.length > 0 ? 1 : 0} / {vouchers.length}</b>
            </span>
            <span>
              Row No: <b className="text-ink">
                {selectedRow ? vouchers.findIndex((v) => v.id === selectedRow) + 1 : (vouchers.length > 0 ? 1 : 0)}
                {" / "}{vouchers.length}
              </b>
            </span>
          </div>
          <div className="flex gap-3 uppercase tracking-wide">
            <span>Total: <b className="text-ink">{total}</b></span>
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Small presentational helpers for the filter panel ──
const FilterRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid grid-cols-12 gap-3 items-center">
    <label className="col-span-5 text-ink-subtle font-semibold">{label}</label>
    <div className="col-span-7">{children}</div>
  </div>
);

const ToggleRow: React.FC<{
  id?: string;
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  onNavigateDown?: (e: React.KeyboardEvent<HTMLElement>) => void;
  onNavigateUp?: (e: React.KeyboardEvent<HTMLElement>) => void;
}> = ({
  id,
  label,
  value,
  onChange,
  onNavigateDown,
  onNavigateUp,
}) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "y" || e.key === "Y") {
      e.preventDefault();
      onChange(true);
    } else if (e.key === "n" || e.key === "N") {
      e.preventDefault();
      onChange(false);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      onChange(!value);
    } else if (e.key === "ArrowDown" || e.key === "Enter") {
      onNavigateDown?.(e);
    } else if (e.key === "ArrowUp") {
      onNavigateUp?.(e);
    }
  };

  return (
    <div className="grid grid-cols-12 gap-3 items-center">
      <label className="col-span-5 text-ink-subtle font-semibold">{label}</label>
      <div
        data-filter-id={id}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="col-span-7 flex gap-2 rounded focus:outline-none focus:ring-1 focus:ring-red-500/50 p-0.5"
      >
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onChange(true)}
          className={`px-3 py-0.5 rounded text-[13px] font-mono font-bold border cursor-pointer ${
            value
              ? "bg-red-600 text-white border-red-600"
              : "bg-card text-ink-muted border-line hover:bg-card-2"
          }`}
        >
          Y
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onChange(false)}
          className={`px-3 py-0.5 rounded text-[13px] font-mono font-bold border cursor-pointer ${
            !value
              ? "bg-card-2 text-ink border-line"
              : "bg-card text-ink-muted border-line hover:bg-card-2"
          }`}
        >
          N
        </button>
      </div>
    </div>
  );
};

export default PaymentVoucherPage;
