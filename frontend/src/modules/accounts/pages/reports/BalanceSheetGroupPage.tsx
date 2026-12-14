import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  FaArrowLeft,
  FaBalanceScale,
  FaDownload,
  FaPrint,
  FaSearch,
  FaSync,
} from "react-icons/fa";
import apiClient from "../../../../api/apiClient";
import { useDetailCache } from "../../../../hooks/useDetailCache";
import { useListCache } from "../../../../hooks/useListCache";
import { usePageShortcuts } from "../../../../hooks/usePageShortcuts";
import { triggerSafeBack } from "../../../../providers/NavigationHistoryProvider";
import { accountService, type AccountLedger } from "../../../../services/accountService";
import { formatAmount } from "../../../../utils/pricingUtils";

interface BSItem {
  ledgerId?: number;
  code: string;
  name: string;
  primaryGroup?: string;
  group: string;
  balance: number;
}

interface BalanceSheetData {
  assets: BSItem[];
  liabilities: BSItem[];
  equity: BSItem[];
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  totalLiabilitiesAndEquity: number;
  isBalanced: boolean;
}

type SortKey = "name" | "balance_desc" | "balance_asc" | "code";

const isoDate = (d: Date) => d.toISOString().split("T")[0];
const today = new Date();
const fyStartYear = today.getMonth() < 3 ? today.getFullYear() - 1 : today.getFullYear();
const DEFAULT_START = isoDate(new Date(fyStartYear, 3, 1));
const DEFAULT_END = isoDate(today);

const normalizeSubGroup = (group: string | null | undefined): string => {
  const g = (group || "Others").trim();
  const lower = g.toLowerCase();
  if (
    lower === "cash in hand" ||
    lower === "cash-in-hand" ||
    lower === "sales representatives" ||
    lower === "sales rep settlements"
  ) {
    return "Cash-in-hand";
  }
  if (lower === "equity" || lower === "opening balance equity" || lower === "capital a/c") {
    return "Capital A/c";
  }
  if (lower === "tax liabilities" || lower === "duties & taxes") {
    return "Duties & Taxes";
  }
  if (lower === "tax assets" || lower === "duties & taxes (input)") {
    return "Duties & Taxes (Input)";
  }
  return g;
};

const inferPrimaryGroup = (it: BSItem, side: "ASSET" | "LIABILITY" | "EQUITY"): string => {
  if (it.primaryGroup) return it.primaryGroup;
  const sub = normalizeSubGroup(it.group).toLowerCase();
  if (side === "EQUITY" || sub === "capital a/c") return "Capital Account";
  if (side === "LIABILITY") {
    if (sub.includes("loan") || sub.includes("borrow") || sub.includes("overdraft")) {
      return "Loans (Liability)";
    }
    return "Current Liabilities";
  }
  if (sub.includes("fixed") || sub.includes("machin") || sub.includes("furniture") || sub.includes("vehicle")) {
    return "Fixed Assets";
  }
  if (sub.includes("invest")) return "Investments";
  return "Current Assets";
};

const displayDate = (iso: string) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
};

const fmt = (n: number, scale: number = 1) => {
  const v = n / scale;
  if (scale === 1) return formatAmount(Math.abs(v));
  return Math.abs(v).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
};

const BalanceSheetGroupPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const groupParam = (searchParams.get("group") || "").trim();
  const scopeParam = searchParams.get("scope") === "primary" ? "primary" : "sub";
  const fromDate = searchParams.get("from") || DEFAULT_START;
  const toDate = searchParams.get("to") || DEFAULT_END;
  const showZero = searchParams.get("showZero") === "Y";
  const parsedScale = Number(searchParams.get("scale") || "1");
  const scaleFactor = [1, 10, 100, 1000, 10000, 100000, 10000000].includes(parsedScale)
    ? parsedScale
    : 1;

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("name");
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const cacheKey = `accounts:balance-sheet:${toDate}:${showZero}:false`;
  const fetcher = useCallback(
    async (signal: AbortSignal): Promise<BalanceSheetData> => {
      const params = new URLSearchParams({
        asOnDate: toDate,
        showZeroBalance: String(showZero),
        groupByCategory: "false",
      });
      const res = await apiClient.get(`/accounts/balance-sheet?${params.toString()}`, { signal });
      return res.data.data as BalanceSheetData;
    },
    [toDate, showZero]
  );

  const { data, loading, refreshing, refresh } = useDetailCache<BalanceSheetData>({
    cacheKey,
    socketModule: "voucher",
    fetcher,
  });

  usePageShortcuts({ onRefresh: refresh });

  // Fallback ledger map (only needed if backend item lacks ledgerId)
  const ledgersFetcher = useCallback(async () => {
    const res = await accountService.fetchLedgers({ page: 1, limit: 1000 });
    const list = res.ledgers || [];
    return { data: list, total: list.length };
  }, []);
  const { data: ledgers } = useListCache<AccountLedger>({
    cacheKey: "accounts:ledgers:all",
    socketModule: "accountLedger",
    fetcher: ledgersFetcher,
  });
  const ledgerByCode = useMemo(() => {
    const m = new Map<string, AccountLedger>();
    for (const l of ledgers) if (l.code) m.set(l.code, l);
    return m;
  }, [ledgers]);

  const { side, rows, groupTotal } = useMemo(() => {
    if (!data || !groupParam) {
      return { side: "ASSET" as "ASSET" | "LIABILITY" | "EQUITY", rows: [] as Array<BSItem & { side: "ASSET" | "LIABILITY" | "EQUITY" }>, groupTotal: 0 };
    }
    const targetLower = groupParam.toLowerCase();
    const targetSubLower = normalizeSubGroup(groupParam).toLowerCase();

    const tagged = [
      ...data.assets.map((i) => ({ ...i, primaryGroup: inferPrimaryGroup(i, "ASSET"), group: normalizeSubGroup(i.group), side: "ASSET" as const })),
      ...data.liabilities.map((i) => ({ ...i, primaryGroup: inferPrimaryGroup(i, "LIABILITY"), group: normalizeSubGroup(i.group), side: "LIABILITY" as const })),
      ...data.equity.map((i) => ({ ...i, primaryGroup: inferPrimaryGroup(i, "EQUITY"), group: normalizeSubGroup(i.group), side: "EQUITY" as const })),
    ].filter((i) => {
      if (i.code === "NET-PNL") return false;
      if (scopeParam === "primary") {
        return i.primaryGroup.toLowerCase() === targetLower;
      }
      return i.group.toLowerCase() === targetLower || i.group.toLowerCase() === targetSubLower;
    });

    const detectedSide = tagged[0]?.side || "ASSET";
    const total = tagged.reduce((s, r) => s + r.balance, 0);

    const q = search.trim().toLowerCase();
    const filtered = q
      ? tagged.filter(
          (r) =>
            (r.name || "").toLowerCase().includes(q) ||
            (r.code || "").toLowerCase().includes(q)
        )
      : tagged;

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === "balance_desc") return Math.abs(b.balance) - Math.abs(a.balance);
      if (sortBy === "balance_asc") return Math.abs(a.balance) - Math.abs(b.balance);
      if (sortBy === "code") return (a.code || "").localeCompare(b.code || "");
      return (a.name || "").localeCompare(b.name || "");
    });

    return { side: detectedSide, rows: sorted, groupTotal: total };
  }, [data, groupParam, scopeParam, search, sortBy]);

  const filteredTotal = useMemo(
    () => rows.reduce((s, r) => s + r.balance, 0),
    [rows]
  );

  // Clamp selected row index when filtered rows change
  useEffect(() => {
    setSelectedIdx((prev) => {
      if (rows.length === 0) return -1;
      if (prev < 0) return 0;
      return Math.min(prev, rows.length - 1);
    });
  }, [rows.length]);

  useEffect(() => {
    if (selectedIdx < 0) return;
    const el = document.querySelector<HTMLElement>(`[data-bs-group-row="${selectedIdx}"]`);
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [selectedIdx]);

  // Open the full Account Ledger statement directly (no intermediate options/filter dialog)
  const openLedgerDirect = useCallback(
    (item: BSItem) => {
      const ledgerId = item.ledgerId ?? ledgerByCode.get(item.code)?.id;
      if (!ledgerId) return;
      navigate(
        `/accounts/ledger-statement?fmt=std&mode=one&acc=${ledgerId}&from=${fromDate}&to=${toDate}`
      );
    },
    [navigate, ledgerByCode, fromDate, toDate]
  );

  const goBackToBalanceSheet = useCallback(() => {
    triggerSafeBack();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const inInput = active?.tagName === "INPUT" || active?.tagName === "SELECT";
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (inInput && search) {
          setSearch("");
          return;
        }
        goBackToBalanceSheet();
        return;
      }
      if (inInput) return;
      if (rows.length === 0) return;

      const maxIdx = rows.length - 1;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(Math.max(i, 0) + 1, maxIdx));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(i - 1, 0));
      } else if (e.key === "Home") {
        e.preventDefault();
        setSelectedIdx(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setSelectedIdx(maxIdx);
      } else if (e.key === "PageDown") {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(Math.max(i, 0) + 12, maxIdx));
      } else if (e.key === "PageUp") {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(i - 12, 0));
      } else if (e.key === "Enter" && selectedIdx >= 0 && rows[selectedIdx]) {
        e.preventDefault();
        openLedgerDirect(rows[selectedIdx]);
      } else if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rows, selectedIdx, search, goBackToBalanceSheet, openLedgerDirect]);

  const toggleShowZero = () => {
    const next = new URLSearchParams(searchParams);
    next.set("showZero", showZero ? "N" : "Y");
    setSearchParams(next, { replace: true });
  };

  const drCrLabel = (itemSide: "ASSET" | "LIABILITY" | "EQUITY", balance: number) => {
    if (Math.abs(balance) < 0.005) return "—";
    if (itemSide === "ASSET") return balance >= 0 ? "Dr" : "Cr";
    return balance >= 0 ? "Cr" : "Dr";
  };

  const exportCSV = () => {
    const lines: string[][] = [
      [`Balance Sheet Group: ${groupParam}`],
      [`As on: ${displayDate(toDate)}`],
      [],
      ["#", "Code", "Account Name", "Dr/Cr", "Amount"],
      ...rows.map((r, idx) => [
        String(idx + 1),
        `"${(r.code || "").replace(/"/g, '""')}"`,
        `"${(r.name || "").replace(/"/g, '""')}"`,
        drCrLabel(r.side, r.balance),
        (r.balance / scaleFactor).toFixed(2),
      ]),
      [],
      ["", "", "Total", drCrLabel(side, filteredTotal), (filteredTotal / scaleFactor).toFixed(2)],
    ];
    const csv = lines.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${groupParam.toLowerCase().replace(/\s+/g, "-")}-${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div data-escape-guarded className="w-full flex-1 flex flex-col min-h-0 p-2 font-sans text-ink">
      {/* Top Toolbar */}
      <div className="bg-card rounded border border-line px-3 py-1.5 mb-2 flex flex-wrap items-center gap-2">
        <button
          onClick={goBackToBalanceSheet}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-card-2 hover:bg-line text-ink rounded text-[13px] font-semibold border border-line"
          title="Back to Balance Sheet (Esc)"
        >
          <FaArrowLeft className="text-[11px]" /> Back
        </button>

        <h3 className="text-sm font-bold text-ink flex items-center gap-2 ml-1">
          <FaBalanceScale className="text-red-500 text-sm" />
          <span className="uppercase">{groupParam || "Balance Sheet Group"}</span>
        </h3>

        <span className="text-[13px] text-ink-muted">
          At the end of <b className="text-ink">{displayDate(toDate)}</b>
          <span className="ml-2 text-ink-subtle">· {rows.length} accounts</span>
          {scaleFactor > 1 && (
            <span className="ml-2 text-ink-subtle">· Scale × {scaleFactor.toLocaleString("en-IN")}</span>
          )}
        </span>

        {refreshing && (
          <span className="flex items-center gap-1 text-[13px] text-red-400">
            <FaSync className="animate-spin" /> Syncing…
          </span>
        )}

        <div className="flex items-center gap-1.5 ml-auto flex-wrap">
          <div className="relative">
            <FaSearch className="absolute left-2 top-1/2 -translate-y-1/2 text-ink-subtle text-[11px]" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search party / code (/)"
              className="pl-6 pr-2 py-1 text-[13px] bg-card-2 border border-line rounded text-ink placeholder:text-ink-subtle focus:outline-none focus:border-red-500 w-52"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="px-2 py-1 text-[13px] bg-card-2 border border-line rounded text-ink focus:outline-none focus:border-red-500"
            title="Sort accounts"
          >
            <option value="name">Sort: Name (A–Z)</option>
            <option value="balance_desc">Sort: Amount (High–Low)</option>
            <option value="balance_asc">Sort: Amount (Low–High)</option>
            <option value="code">Sort: Code</option>
          </select>

          <button
            onClick={toggleShowZero}
            className={`px-2 py-1 rounded text-[13px] font-semibold border ${
              showZero
                ? "bg-red-600/15 border-red-500/40 text-red-500"
                : "bg-card-2 hover:bg-line border-line text-ink-muted"
            }`}
            title="Toggle zero-balance accounts"
          >
            {showZero ? "Zero Bal: On" : "Zero Bal: Off"}
          </button>

          <button
            onClick={() => window.print()}
            disabled={!data}
            className="flex items-center gap-1 px-2 py-1 bg-card-2 hover:bg-line text-ink-muted rounded text-[13px] font-semibold border border-line disabled:opacity-50"
          >
            <FaPrint /> Print
          </button>
          <button
            onClick={exportCSV}
            disabled={rows.length === 0}
            className="flex items-center gap-1 px-2 py-1 bg-card-2 hover:bg-line text-ink-muted rounded text-[13px] font-semibold border border-line disabled:opacity-50"
          >
            <FaDownload /> Export
          </button>
          <button
            onClick={refresh}
            disabled={refreshing}
            className="flex items-center gap-1 px-2 py-1 bg-card-2 hover:bg-line text-ink-muted rounded text-[13px] font-semibold border border-line disabled:opacity-50"
          >
            <FaSync className={refreshing ? "animate-spin text-red-500" : ""} /> Refresh
          </button>
        </div>
      </div>

      {/* Table Body */}
      {loading && !data ? (
        <div className="bg-card border border-line rounded p-12 text-center text-xs text-ink-subtle">
          Loading…
        </div>
      ) : (
        <div className="w-full flex-1 flex flex-col bg-card rounded-2xl shadow-sm border border-line overflow-hidden min-h-0">
          <div className="px-3 py-1 border-b border-line text-[13px] text-ink-muted flex items-center justify-between shrink-0">
            <span>
              Group: <b className="text-ink uppercase">{groupParam}</b> · Period:{" "}
              <b className="text-ink">{displayDate(fromDate)}</b> to{" "}
              <b className="text-ink">{displayDate(toDate)}</b>
            </span>
            <span className="text-ink-subtle text-[12px]">
              Click any account to open full ledger directly
            </span>
          </div>

          <div className="overflow-auto flex-1 min-h-0">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-head border-b-2 border-line">
                  <th className="px-3 py-1.5 text-[12px] font-bold uppercase text-ink-subtle border-r border-line w-14 bg-head text-right">
                    #
                  </th>
                  <th className="px-3 py-1.5 text-[12px] font-bold uppercase text-ink-subtle border-r border-line w-40 bg-head">
                    Code
                  </th>
                  <th className="px-3 py-1.5 text-[12px] font-bold uppercase text-blue-600 border-r border-line bg-head">
                    Particulars / Account Name
                  </th>
                  <th className="px-3 py-1.5 text-[12px] font-bold uppercase text-ink-subtle border-r border-line w-20 text-center bg-head">
                    Dr / Cr
                  </th>
                  <th className="px-3 py-1.5 text-[12px] font-bold uppercase text-ink w-44 text-right bg-head">
                    Amount ({scaleFactor === 1 ? "₹" : `₹ × ${scaleFactor}`})
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-[13px] text-ink-subtle">
                      No accounts found in <b className="text-ink">{groupParam}</b>
                      {search ? ` matching "${search}"` : ""}.
                    </td>
                  </tr>
                ) : (
                  rows.map((r, idx) => {
                    const isSelected = selectedIdx === idx;
                    const typeTag = drCrLabel(r.side, r.balance);
                    const isContra = r.balance < 0;
                    return (
                      <tr
                        key={`${r.code}-${idx}`}
                        data-bs-group-row={idx}
                        onClick={() => {
                          setSelectedIdx(idx);
                          openLedgerDirect(r);
                        }}
                        title="Click to open full ledger directly"
                        className={`border-b border-line-soft/60 cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-black text-white"
                            : "hover:bg-card-2/60 text-ink"
                        }`}
                      >
                        <td
                          className={`px-3 py-1 text-[12px] text-right font-mono border-r border-line-soft/50 ${
                            isSelected ? "text-white/70" : "text-ink-subtle"
                          }`}
                        >
                          {idx + 1}
                        </td>
                        <td
                          className={`px-3 py-1 text-[12px] font-mono border-r border-line-soft/50 ${
                            isSelected ? "text-white/80" : "text-ink-muted"
                          }`}
                        >
                          {r.code}
                        </td>
                        <td
                          className={`px-3 py-1 text-[13px] font-medium border-r border-line-soft/50 ${
                            isSelected ? "text-white" : "text-ink"
                          }`}
                        >
                          {r.name}
                        </td>
                        <td
                          className={`px-3 py-1 text-[12px] font-semibold text-center border-r border-line-soft/50 ${
                            isSelected
                              ? "text-white"
                              : isContra
                                ? "text-amber-500"
                                : "text-ink-muted"
                          }`}
                        >
                          {typeTag}
                        </td>
                        <td
                          className={`px-3 py-1 text-[13px] text-right font-mono font-semibold ${
                            isSelected
                              ? "text-white"
                              : isContra
                                ? "text-amber-500"
                                : "text-ink"
                          }`}
                        >
                          {r.balance < 0 ? "-" : ""}
                          {fmt(r.balance, scaleFactor)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot className="sticky bottom-0 z-10">
                <tr className="bg-card-2 border-t-2 border-line">
                  <td colSpan={3} className="px-3 py-1.5 text-[13px] font-bold uppercase text-ink border-r border-line bg-card-2">
                    Total ({rows.length} {rows.length === 1 ? "Account" : "Accounts"})
                    {search && Math.abs(filteredTotal - groupTotal) > 0.005 && (
                      <span className="ml-2 text-[12px] font-normal normal-case text-ink-subtle">
                        (Full group total: ₹{fmt(groupTotal, scaleFactor)})
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-[12px] font-bold text-center text-ink-muted border-r border-line bg-card-2">
                    {drCrLabel(side, filteredTotal)}
                  </td>
                  <td className="px-3 py-1.5 text-[13px] text-right font-mono font-bold text-ink bg-card-2">
                    {filteredTotal < 0 ? "-" : ""}
                    {fmt(filteredTotal, scaleFactor)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="px-3 py-1 text-[13px] text-ink-subtle italic border-t border-line bg-card-2/40 flex items-center gap-3 shrink-0">
            <span><kbd className="px-1 border border-line rounded bg-card">↑ ↓</kbd> nav</span>
            <span><kbd className="px-1 border border-line rounded bg-card">Enter</kbd> open full ledger</span>
            <span><kbd className="px-1 border border-line rounded bg-card">/</kbd> search</span>
            <span><kbd className="px-1 border border-line rounded bg-card">Esc</kbd> back to Balance Sheet</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default BalanceSheetGroupPage;
