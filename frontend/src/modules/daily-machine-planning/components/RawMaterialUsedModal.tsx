import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { FaFlask, FaCheckCircle, FaExclamationTriangle, FaLayerGroup, FaBoxes, FaFilter, FaTimes } from "react-icons/fa";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import CommonLoader from "../../../components/ui/Loader/CommonLoader";
import CustomButton from "../../../components/ui/Button/Button";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import { dailyPlanService } from "../../../services/dailyPlanService";
import { formatDateDMY } from "../../../utils/dateUtils";

interface RawMaterialUsedModalProps {
  show: boolean;
  onHide: () => void;
  defaultDate?: string;
  weekStart?: string;
  weekEnd?: string;
}

// ── Reusable filter row ──────────────────────────────────────────────────────
const FilterRow: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder: string;
}> = ({ label, value, onChange, options, placeholder }) => (
  <div className="space-y-1.5">
    <p className="text-[10px] font-bold uppercase tracking-widest text-ink-subtle">{label}</p>
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-9 rounded-lg border border-line bg-card px-3 pr-8 text-xs font-medium text-ink appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent transition-colors"
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center">
        <svg className="w-3 h-3 text-ink-subtle" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  </div>
);

// ── Main modal ───────────────────────────────────────────────────────────────
export const RawMaterialUsedModal: React.FC<RawMaterialUsedModalProps> = ({
  show,
  onHide,
  defaultDate,
  weekStart,
  weekEnd,
}) => {
  const [mode, setMode]               = useState<"day" | "week">(defaultDate ? "day" : "week");
  const [selectedDate, setSelectedDate] = useState(defaultDate || weekStart || "");
  const [activeTab, setActiveTab]     = useState<"summary" | "entries">("summary");
  const [loading, setLoading]         = useState(false);
  const [data, setData]               = useState<any>(null);
  const [filterOpen, setFilterOpen]   = useState(false);

  // pending (inside panel) vs applied (drives fetch + table)
  const [pendingMachine,  setPendingMachine]  = useState("");
  const [pendingShift,    setPendingShift]    = useState("");
  const [pendingFromDate, setPendingFromDate] = useState("");
  const [pendingToDate,   setPendingToDate]   = useState("");

  const [machineFilter,  setMachineFilter]  = useState("");
  const [shiftFilter,    setShiftFilter]    = useState("");
  const [fromDateFilter, setFromDateFilter] = useState("");
  const [toDateFilter,   setToDateFilter]   = useState("");

  const panelRef = useRef<HTMLDivElement>(null);

  // close filter panel on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node))
        setFilterOpen(false);
    };
    if (filterOpen) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [filterOpen]);

  useEffect(() => {
    if (!show) return;
    if (defaultDate) { setMode("day"); setSelectedDate(defaultDate); }
    else if (weekStart) { setMode("week"); setSelectedDate(weekStart); }
    setPendingMachine(""); setPendingShift(""); setPendingFromDate(""); setPendingToDate("");
    setMachineFilter("");  setShiftFilter("");  setFromDateFilter("");  setToDateFilter("");
  }, [show, defaultDate, weekStart]);

  const fetchUsage = useCallback(async () => {
    if (!show) return;
    setLoading(true);
    try {
      let params: Record<string, string>;
      if (fromDateFilter && toDateFilter) {
        params = { startDate: fromDateFilter, endDate: toDateFilter };
      } else if (mode === "week" && weekStart && weekEnd) {
        params = { startDate: weekStart, endDate: weekEnd };
      } else {
        params = { date: selectedDate || weekStart || "" };
      }
      const res = await dailyPlanService.getRmUsed(params);
      setData(res);
    } catch { setData(null); }
    finally  { setLoading(false); }
  }, [show, mode, selectedDate, weekStart, weekEnd, fromDateFilter, toDateFilter]);

  useEffect(() => { fetchUsage(); }, [fetchUsage]);

  // option lists derived from loaded data
  const machineOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of data?.entries || [])
      if (e.machineId && !seen.has(e.machineId)) seen.set(e.machineId, e.machineName || e.machineId);
    return Array.from(seen.entries()).map(([v, l]) => ({ value: v, label: l }));
  }, [data]);

  const shiftOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const e of data?.entries || []) if (e.shiftId) seen.add(e.shiftId);
    return Array.from(seen).map((s) => ({ value: s, label: s }));
  }, [data]);

  const activeFilterCount = [machineFilter, shiftFilter, fromDateFilter, toDateFilter].filter(Boolean).length;

  const applyFilters = () => {
    setMachineFilter(pendingMachine);
    setShiftFilter(pendingShift);
    setFromDateFilter(pendingFromDate);
    setToDateFilter(pendingToDate);
    setFilterOpen(false);
  };

  const clearFilters = () => {
    setPendingMachine(""); setPendingShift(""); setPendingFromDate(""); setPendingToDate("");
    setMachineFilter("");  setShiftFilter("");  setFromDateFilter("");  setToDateFilter("");
    setFilterOpen(false);
  };

  // filtered & reaggregated data
  const filteredEntries = useMemo(() => {
    if (!data?.entries) return [];
    return data.entries.filter((e: any) => {
      if (machineFilter && e.machineId !== machineFilter) return false;
      if (shiftFilter   && e.shiftId   !== shiftFilter  ) return false;
      return true;
    });
  }, [data, machineFilter, shiftFilter]);

  // Lookup map: rawMaterialId → issuedQty from the full (unfiltered) rawMaterials list
  const issuedQtyMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of data?.rawMaterials || []) m.set(r.rawMaterialId, r.issuedQty || 0);
    return m;
  }, [data]);

  const filteredRawMaterials = useMemo(() => {
    if (!machineFilter && !shiftFilter) return data?.rawMaterials || [];
    const rm = new Map<string, any>();
    for (const e of filteredEntries) {
      for (const b of e.rmBreakdown || []) {
        const ex = rm.get(b.rawMaterialId) || {
          rawMaterialId: b.rawMaterialId, materialName: b.materialName,
          // issuedQty comes from the full date-range total (not filterable by machine)
          issuedQty: issuedQtyMap.get(b.rawMaterialId) || 0,
          usedForGoodQty: 0, wastageQty: 0, totalUsedQty: 0,
        };
        ex.usedForGoodQty = Math.round((ex.usedForGoodQty + (b.usedForGoodQty || 0)) * 1000) / 1000;
        ex.wastageQty     = Math.round((ex.wastageQty     + (b.wastageQty     || 0)) * 1000) / 1000;
        ex.totalUsedQty   = Math.round((ex.totalUsedQty   + (b.totalUsedQty   || 0)) * 1000) / 1000;
        rm.set(b.rawMaterialId, ex);
      }
    }
    return Array.from(rm.values()).map((r) => ({
      ...r, varianceQty: Math.round((r.issuedQty - r.totalUsedQty) * 1000) / 1000,
    }));
  }, [filteredEntries, machineFilter, shiftFilter, data]);

  const productCount = useMemo(() => {
    return new Set(filteredEntries.map((e: any) => e.productCode).filter(Boolean)).size;
  }, [filteredEntries]);

  const summary = useMemo(() => {
    if (!machineFilter && !shiftFilter) return data?.summary || {
      totalProduced: 0, totalGoodPieces: 0, totalRejectedPieces: 0,
      totalScrapQty: 0, totalRmUsedForGood: 0, totalRmWastage: 0, totalRmUsed: 0,
    };
    let tp = 0, tg = 0, tr = 0, ts = 0, tug = 0, tw = 0;
    for (const e of filteredEntries) {
      tp += Number(e.totalQtyProduced || 0);
      tg += Number(e.goodQty          || 0);
      tr += Number(e.rejectQty        || 0);
      ts += Number(e.scrapQty         || 0);
      tug += Number(e.rmUsedForGood   || 0);
      tw  += Number(e.rmWastage       || 0);
    }
    return {
      totalProduced: tp, totalGoodPieces: tg, totalRejectedPieces: tr, totalScrapQty: ts,
      totalRmUsedForGood: Math.round(tug * 1000) / 1000,
      totalRmWastage:     Math.round(tw  * 1000) / 1000,
      totalRmUsed:        Math.round((tug + tw) * 1000) / 1000,
    };
  }, [filteredEntries, machineFilter, shiftFilter, data]);

  const fmt = (n: number, d = 3) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: d });

  const kpiCards = [
    { label: "Total Produced",    val: fmt(summary.totalProduced, 0),   unit: "pcs",   cls: "text-ink" },
    { label: "Perfect Pieces",    val: fmt(summary.totalGoodPieces, 0), unit: "pcs",   cls: "text-emerald-500" },
    { label: "Rejected / Scrap",  val: fmt((summary.totalRejectedPieces || 0) + (summary.totalScrapQty || 0), 1), unit: "pcs", cls: "text-rose-500" },
    { label: "RM Used (Perfect)", val: fmt(summary.totalRmUsedForGood), unit: "kg",    cls: "text-sky-500" },
    { label: "RM Wastage",        val: fmt(summary.totalRmWastage),     unit: "kg",    cls: "text-amber-500" },
    { label: "Total RM Used",     val: fmt(summary.totalRmUsed),        unit: "kg",    cls: "text-accent" },
    { label: "Products",          val: String(productCount),            unit: "types", cls: "text-violet-500" },
  ];

  // ── columns ────────────────────────────────────────────────────────────────
  const rmColumns: DataTableColumn<any>[] = [
    { header: "#", width: "44px", align: "center",
      render: (_r, i) => <span className="text-xs text-ink-subtle font-mono">{i + 1}</span> },
    { header: "RAW MATERIAL",
      render: (r) => (
        <div>
          <div className="font-semibold text-xs text-ink">{r.materialName}</div>
          <div className="text-[11px] font-mono text-ink-subtle">{r.rawMaterialId}</div>
        </div>
      )},
    { header: "ISSUED", align: "right",
      render: (r) => <span className="font-mono text-xs text-ink">{fmt(r.issuedQty)} <span className="text-[10px] text-ink-subtle">kg</span></span> },
    { header: "USED (PERFECT)", align: "right",
      render: (r) => <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">{fmt(r.usedForGoodQty)} <span className="text-[10px] opacity-70">kg</span></span> },
    { header: "WASTAGE", align: "right",
      render: (r) => <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">{fmt(r.wastageQty)} <span className="text-[10px] opacity-70">kg</span></span> },
    { header: "TOTAL USED", align: "right",
      render: (r) => <span className="font-mono text-xs font-extrabold text-ink">{fmt(r.totalUsedQty)} <span className="text-[10px] text-ink-subtle">kg</span></span> },
    { header: "VARIANCE", align: "right",
      render: (r) => {
        const v = Number(r.varianceQty || 0);
        return <span className={`font-mono text-xs font-bold ${v < 0 ? "text-amber-600 dark:text-amber-400" : "text-sky-600 dark:text-sky-400"}`}>
          {v > 0 ? `+${fmt(v)}` : fmt(v)} <span className="text-[10px] opacity-70">kg</span>
        </span>;
      }},
  ];

  const entryColumns: DataTableColumn<any>[] = [
    { header: "DATE",
      render: (r) => <span className="font-mono text-xs text-ink whitespace-nowrap">{formatDateDMY(r.productionDate)}</span> },
    { header: "MACHINE",
      render: (r) => (
        <div>
          <div className="font-semibold text-xs text-ink">{r.machineName}</div>
          <div className="text-[11px] font-mono text-ink-subtle">{r.machineId}</div>
        </div>
      )},
    { header: "SHIFT", align: "center",
      render: (r) => <span className="text-xs font-mono font-semibold text-ink bg-card-2 px-2 py-0.5 rounded">{r.shiftId}</span> },
    { header: "PRODUCT",
      render: (r) => (
        <div>
          <div className="font-semibold text-xs text-ink">{r.productName}</div>
          <div className="text-[11px] font-mono text-ink-subtle">{r.productCode}</div>
        </div>
      )},
    { header: "PRODUCED", align: "right",
      render: (r) => <span className="font-mono text-xs text-ink">{fmt(r.totalQtyProduced, 0)}</span> },
    { header: "PERFECT PCS", align: "right",
      render: (r) => <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">{fmt(r.goodQty, 0)}</span> },
    { header: "REJ / SCRAP", align: "right",
      render: (r) => <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">{fmt(Number(r.rejectQty || 0) + Number(r.scrapQty || 0), 1)}</span> },
    { header: "RM USED", align: "right",
      render: (r) => <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400">{fmt(r.rmUsedForGood)} <span className="text-[10px] opacity-70">kg</span></span> },
    { header: "RM WASTAGE", align: "right",
      render: (r) => <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">{fmt(r.rmWastage)} <span className="text-[10px] opacity-70">kg</span></span> },
  ];

  return (
    <CommonModal
      show={show}
      onHide={onHide}
      title={
        <div className="flex items-center gap-2">
          <FaFlask className="text-accent" />
          <span>Raw Material Used (Hourly Production + BOM)</span>
        </div>
      }
      maxWidth="6xl"
    >
      <div className="flex flex-col gap-0">

        {/* ══ SECTION 1 — Toolbar ══════════════════════════════════════════════ */}
        <div className="flex items-center justify-between gap-3 px-1 pb-4 border-b border-line">

          {/* Left: date mode toggle + inline date input */}
          <div className="flex items-center gap-2">
            {weekStart && weekEnd && (
              <div className="flex items-center gap-1 rounded-lg border border-line bg-card-2 p-1">
                <CustomButton size="sm" variant={mode === "day"  ? "primary" : "secondary"} text="Single Day"
                  onClick={() => setMode("day")} />
                <CustomButton size="sm" variant={mode === "week" ? "primary" : "secondary"}
                  text={`Full Week (${formatDateDMY(weekStart)} – ${formatDateDMY(weekEnd)})`}
                  onClick={() => setMode("week")} />
              </div>
            )}
            {mode === "day" && (
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="h-9 rounded-lg border border-line bg-card px-3 text-xs font-medium text-ink focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent transition-colors"
              />
            )}
          </div>

          {/* Right: Filters button + tabs */}
          <div className="flex items-center gap-2 relative" ref={panelRef}>

            {/* Filters button */}
            <button
              onClick={() => {
                setPendingMachine(machineFilter);
                setPendingShift(shiftFilter);
                setPendingFromDate(fromDateFilter);
                setPendingToDate(toDateFilter);
                setFilterOpen((p) => !p);
              }}
              className={`relative flex items-center gap-2 h-9 rounded-lg border px-4 text-xs font-semibold transition-colors
                ${activeFilterCount > 0
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-line bg-card text-ink hover:border-accent/50"}`}
            >
              <FaFilter className="text-[11px]" />
              Filters
              {activeFilterCount > 0 && (
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[9px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* Filter panel (floating) */}
            {filterOpen && (
              <div className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-line bg-card shadow-2xl">
                <div className="flex items-center justify-between border-b border-line px-4 py-3">
                  <span className="text-sm font-bold text-ink">Filter</span>
                  <button onClick={() => setFilterOpen(false)} className="text-ink-subtle hover:text-ink transition-colors">
                    <FaTimes className="text-xs" />
                  </button>
                </div>
                <div className="space-y-4 p-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-ink-subtle">From Date</p>
                      <input type="date" value={pendingFromDate}
                        onChange={(e) => setPendingFromDate(e.target.value)}
                        className="w-full h-9 rounded-lg border border-line bg-card-2 px-3 text-xs font-medium text-ink focus:outline-none focus:ring-1 focus:ring-accent transition-colors" />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-ink-subtle">To Date</p>
                      <input type="date" value={pendingToDate} min={pendingFromDate || undefined}
                        onChange={(e) => setPendingToDate(e.target.value)}
                        className="w-full h-9 rounded-lg border border-line bg-card-2 px-3 text-xs font-medium text-ink focus:outline-none focus:ring-1 focus:ring-accent transition-colors" />
                    </div>
                  </div>
                  <FilterRow label="Machine" value={pendingMachine} onChange={setPendingMachine}
                    options={machineOptions} placeholder="All Machines" />
                  <FilterRow label="Shift" value={pendingShift} onChange={setPendingShift}
                    options={shiftOptions} placeholder="All Shifts" />
                </div>
                <div className="flex items-center gap-2 border-t border-line px-4 py-3">
                  <button onClick={clearFilters}
                    className="flex-1 h-9 rounded-lg border border-line text-xs font-semibold text-ink hover:bg-card-2 transition-colors">
                    Clear
                  </button>
                  <button onClick={applyFilters}
                    className="flex-1 h-9 rounded-lg bg-accent text-xs font-semibold text-white hover:opacity-90 transition-opacity">
                    Apply
                  </button>
                </div>
              </div>
            )}

            {/* Divider */}
            <div className="h-6 w-px bg-line mx-1" />

            {/* Tab buttons */}
            <CustomButton size="sm" variant={activeTab === "summary" ? "primary" : "secondary"}
              icon={FaLayerGroup} text={`RM Summary (${filteredRawMaterials.length})`}
              onClick={() => setActiveTab("summary")} />
            <CustomButton size="sm" variant={activeTab === "entries" ? "primary" : "secondary"}
              icon={FaCheckCircle} text={`Hourly Entries (${filteredEntries.length})`}
              onClick={() => setActiveTab("entries")} />
          </div>
        </div>

        {/* ══ SECTION 2 — KPI Strip ════════════════════════════════════════════ */}
        <div className="border-b border-line py-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {kpiCards.map((k) => (
            <div key={k.label} className="rounded-xl border border-line bg-card p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink-subtle leading-tight">
                {k.label}
              </div>
              <div className={`mt-1 text-base font-extrabold font-mono leading-none ${k.cls}`}>
                {k.val}
              </div>
              <div className="mt-0.5 text-[10px] font-semibold text-ink-subtle">{k.unit}</div>
            </div>
          ))}
        </div>
        </div>

        {/* ══ SECTION 3 — Table ════════════════════════════════════════════════ */}
        <div className="pt-4">
          <div className="rounded-xl border border-line overflow-hidden">
            {loading ? (
              <div className="py-16">
                <CommonLoader text="Calculating BOM raw material usage..." fullScreen={false} />
              </div>
            ) : activeTab === "summary" ? (
              <DataTable
                columns={rmColumns}
                data={filteredRawMaterials}
                rowKey={(r) => r.rawMaterialId}
                emptyMessage={
                  <div className="py-10 text-center text-xs text-ink-subtle flex flex-col items-center gap-1">
                    <FaExclamationTriangle className="opacity-40 text-lg" />
                    <span>No hourly production entries or BOM mappings found for the selected period.</span>
                  </div>
                }
              />
            ) : (
              <DataTable
                columns={entryColumns}
                data={filteredEntries}
                rowKey={(r) => r.hourlyProductionId}
                emptyMessage={
                  <div className="py-10 text-center text-xs text-ink-subtle flex flex-col items-center gap-1">
                    <FaBoxes className="opacity-40 text-lg" />
                    <span>No hourly production entries found for the selected period.</span>
                  </div>
                }
              />
            )}
          </div>
        </div>
      </div>
    </CommonModal>
  );
};

export default RawMaterialUsedModal;
