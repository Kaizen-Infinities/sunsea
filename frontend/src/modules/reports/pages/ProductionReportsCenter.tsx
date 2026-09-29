import { formatDate, formatDateDMY } from "../../../utils/dateUtils";
import { getPlanStatusInfo } from "../../../utils/planningUtils";
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { toast } from "react-toastify";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import { useAppDispatch, useAppSelector } from "../../../hooks/reduxHooks";
import { fetchMachines } from "../../../features/machines/machineSlice";
import { reportsService } from "../../../services/reportsService";
import Button from "../../../components/ui/Button/Button";
import ExportCSVButton from "../../../components/ui/ExportCSVButton/ExportCSVButton";
import ColumnToggle from "../../../components/ui/ColumnToggle/ColumnToggle";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import DataTable from "../../../components/ui/table/DataTable";
import type { DataTableColumn } from "../../../components/ui/table/DataTable";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import { DATE_RANGE_OPTIONS } from "../../../constants/selectOption";
import { useListCache } from "../../../hooks/useListCache";
import { useSocketSync } from "../../../hooks/useSocketSync";
import { usePermission } from "../../../hooks/usePermission";

const STATIC_PRODUCTION_SHIFTS = [
  { label: "Day Shift", value: "DAY" },
  { label: "Night Shift", value: "NIGHT" }
];

const DEFAULT_COLUMNS = [
  "DATE", "MACHINE", "PROD. ORDER", "PRODUCT", "SHIFT",
  "OPERATOR", "TARGET QTY", "PRODUCED", "REJECTED", "SCRAP",
  "STATUS"
];

const ProductionReportsCenter: React.FC = () => {
  const dispatch = useAppDispatch();
  const { can } = usePermission();

  const { data: machines } = useAppSelector((state) => state.machines);

  // Filters state
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedMachine, setSelectedMachine] = useState("");
  const [selectedShift, setSelectedShift] = useState("");

  // Draft filters
  const [draftStartDate, setDraftStartDate] = useState("");
  const [draftEndDate, setDraftEndDate] = useState("");
  const [dateRangePreset, setDateRangePreset] = useState("custom");
  const [draftMachine, setDraftMachine] = useState(selectedMachine);
  const [draftShift, setDraftShift] = useState(selectedShift);

  // Server-side pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [visibleColumns, setVisibleColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem("productionReportVisibleColumns");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((c: string) => c !== "EFFICIENCY");
        if (parsed.daily && Array.isArray(parsed.daily)) return parsed.daily.filter((c: string) => c !== "EFFICIENCY");
      } catch (e) {
        return DEFAULT_COLUMNS;
      }
    }
    return DEFAULT_COLUMNS;
  });

  const handleVisibleColumnsChange = (newCols: string[]) => {
    setVisibleColumns(newCols);
    localStorage.setItem("productionReportVisibleColumns", JSON.stringify(newCols));
  };

  useEffect(() => {
    dispatch(fetchMachines());
  }, [dispatch]);

  // Load report data from backend with server-side pagination and caching
  const cacheKey = `dailyProductionReport:${page}:${pageSize}:${startDate}:${endDate}:${selectedMachine}:${selectedShift}`;

  const fetcher = useCallback(async (_signal: AbortSignal) => {
    const res = await reportsService.getDailyProductionReport({
      startDate,
      endDate,
      machineId: selectedMachine,
      shiftId: selectedShift,
      page,
      limit: pageSize,
    });
    const data = res?.data?.data || res?.data || [];
    const total = res?.data?.total ?? res?.total ?? 0;
    return { data, total };
  }, [startDate, endDate, selectedMachine, selectedShift, page, pageSize]);

  const { data: reportData, total, loading: loadingReports } = useListCache({
    cacheKey,
    socketModule: "hourlyProduction",
    fetcher,
  });

  const totalPages = Math.ceil((total || 0) / pageSize) || 1;

  // Background socket updates for production order and daily plan changes
  useSocketSync("hourlyProduction", undefined, () => {});
  useSocketSync("dailyPlan", undefined, () => {});
  useSocketSync("productionOrder", undefined, () => {});

  // Fetch full dataset for CSV export without pagination limit
  const fetchCSVAllData = useCallback(async () => {
    const res = await reportsService.getDailyProductionReport({
      startDate,
      endDate,
      machineId: selectedMachine,
      shiftId: selectedShift,
      page: 1,
      limit: 10000,
    });
    return res?.data?.data || res?.data || [];
  }, [startDate, endDate, selectedMachine, selectedShift]);

  const csvColumns = useMemo(() => [
    { header: "Date", accessor: (item: any) => item.date ? `="${formatDateDMY(item.date)}"` : "-" },
    { header: "Machine", accessor: (item: any) => item.machineName },
    { header: "Prod. Order", accessor: (item: any) => item.productionOrder },
    { header: "Product", accessor: (item: any) => item.productName },
    { header: "Shift", accessor: (item: any) => item.shiftName },
    { header: "Operator", accessor: (item: any) => item.operatorName },
    { header: "Target Qty", accessor: (item: any) => item.target },
    { header: "Produced", accessor: (item: any) => item.produced },
    { header: "Rejected", accessor: (item: any) => item.rejected },
    { header: "Scrap", accessor: (item: any) => item.scrap },
    { 
      header: "Status", 
      accessor: (item: any) => {
        const target = Number(item.target || 0);
        const produced = Number(item.produced || 0);
        if (target === 0 && produced === 0) return item.status || "Planned";
        return getPlanStatusInfo(target, produced).statusText;
      }
    }
  ], []);

  const csvFilename = useMemo(() => {
    const s = startDate || "all";
    const e = endDate || "all";
    return `Daily_Production_${s}_${e}.csv`;
  }, [startDate, endDate]);

  const handleApplyFilters = () => {
    if (draftStartDate && draftEndDate && new Date(draftStartDate) > new Date(draftEndDate)) {
      toast.error("Start Date cannot be after End Date");
      return;
    }
    setStartDate(draftStartDate);
    setEndDate(draftEndDate);
    setSelectedMachine(draftMachine);
    setSelectedShift(draftShift);
    setPage(1);
  };

  const handleClearFilters = () => {
    setDraftStartDate("");
    setDraftEndDate("");
    setDateRangePreset("custom");
    setDraftMachine("");
    setDraftShift("");

    setStartDate("");
    setEndDate("");
    setSelectedMachine("");
    setSelectedShift("");
    setPage(1);
  };

  const handleDateRangeChange = (val: string) => {
    setDateRangePreset(val);
    if (val === "custom") return;

    const today = new Date();
    let start = new Date();
    let end = new Date();

    if (val === "today") {
      // both today
    } else if (val === "yesterday") {
      start.setDate(today.getDate() - 1);
      end.setDate(today.getDate() - 1);
    } else if (val === "last_week") {
      start.setDate(today.getDate() - 7);
    } else if (val === "last_month") {
      start.setMonth(today.getMonth() - 1);
    } else if (val === "last_6_months") {
      start.setMonth(today.getMonth() - 6);
    } else if (val === "last_year") {
      start.setFullYear(today.getFullYear() - 1);
    }

    setDraftStartDate(start.toISOString().split("T")[0]);
    setDraftEndDate(end.toISOString().split("T")[0]);
  };

  const tableColumns: DataTableColumn<any>[] = [
    { header: "DATE", render: (item: any) => <span className="font-semibold text-ink">{formatDate(item.date)}</span> },
    { header: "MACHINE", render: (item: any) => item.machineName },
    { header: "PROD. ORDER", render: (item: any) => item.productionOrder },
    { header: "PRODUCT", render: (item: any) => item.productName },
    { header: "SHIFT", render: (item: any) => item.shiftName },
    { header: "OPERATOR", render: (item: any) => item.operatorName },
    { header: "TARGET QTY", render: (item: any) => item.target },
    { 
      header: "PRODUCED", 
      render: (item: any) => (
        <span 
          className="text-emerald-600 font-semibold cursor-help"
          title={item.rejected > 0 ? `Gross Produced: ${item.produced + item.rejected} | Rejected: ${item.rejected}` : undefined}
        >
          {item.produced}
        </span>
      ) 
    },
    { header: "REJECTED", render: (item: any) => <span className="text-red-500 font-medium">{item.rejected}</span> },
    { header: "SCRAP", render: (item: any) => <span className="text-amber-500 font-medium">{item.scrap}</span> },
    { 
      header: "STATUS", 
      render: (item: any) => {
        const target = Number(item.target || 0);
        const produced = Number(item.produced || 0);
        if (target === 0 && produced === 0) {
          return (
            <StatusBadge 
              status="CUSTOM" 
              customText={item.status || "Planned"} 
              customColor={{ bg: "rgba(100,116,139,0.15)", text: "#94a3b8" }} 
            />
          );
        }
        const { statusText, customColor } = getPlanStatusInfo(target, produced);
        return <StatusBadge status="CUSTOM" customText={statusText} customColor={customColor} />;
      }
    }
  ];

  const currentHeaders = tableColumns.map(c => c.header as string);
  const finalColumns = tableColumns.filter(c => visibleColumns.includes(c.header as string));

  return (
    <div className="w-full">
      <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-6 border-b border-line">
          <div>
            <h2 className="text-2xl font-bold text-ink">Production Reports</h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 relative w-full lg:w-auto">
            {can("production-reports.export") && (
              <ExportCSVButton
                fetchData={fetchCSVAllData}
                columns={csvColumns.filter(c => visibleColumns.map(v => v.toLowerCase()).includes(c.header.toLowerCase()))}
                filename={csvFilename}
                text="Export CSV"
              />
            )}
          </div>
        </div>

        <div className="p-6 border-b border-line">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
            <div>
              <label className="block mb-1 text-[11px] uppercase tracking-wider text-ink-subtle font-bold">Date Range</label>
              <SelectInput
                name="dateRangePreset"
                value={dateRangePreset}
                options={DATE_RANGE_OPTIONS}
                hideLabel={true}
                onChange={(e) => handleDateRangeChange(e.target.value)}
              />
            </div>
            <div>
              <label className="block mb-1 text-[11px] uppercase tracking-wider text-ink-subtle font-bold">Start Date</label>
              <DatePickerCalendar
                name="draftStartDate"
                value={draftStartDate}
                onChange={(e) => { setDraftStartDate(e.target.value); setDateRangePreset("custom"); }}
              />
            </div>
            <div>
              <label className="block mb-1 text-[11px] uppercase tracking-wider text-ink-subtle font-bold">End Date</label>
              <DatePickerCalendar
                name="draftEndDate"
                value={draftEndDate}
                onChange={(e) => { setDraftEndDate(e.target.value); setDateRangePreset("custom"); }}
              />
            </div>
            <div>
              <label className="block mb-1 text-[11px] uppercase tracking-wider text-ink-subtle font-bold">Machine</label>
              <SelectInput
                name="draftMachine"
                value={draftMachine}
                options={machines.map(m => ({ label: m.machineName, value: m?.machineId || "" }))}
                defaultOptionLabel="All Machines"
                hideLabel={true}
                onChange={(e) => setDraftMachine(e.target.value)}
              />
            </div>
            <div>
              <label className="block mb-1 text-[11px] uppercase tracking-wider text-ink-subtle font-bold">Shift</label>
              <SelectInput
                name="draftShift"
                value={draftShift}
                options={STATIC_PRODUCTION_SHIFTS}
                defaultOptionLabel="All Shifts"
                hideLabel={true}
                onChange={(e) => setDraftShift(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 mt-6 pt-4 border-t border-line">
            <div className="flex items-center gap-4">
              <ColumnToggle
                columns={tableColumns}
                visibleColumns={visibleColumns}
                setVisibleColumns={handleVisibleColumnsChange}
              />
            </div>
            <div className="flex items-center gap-3">
              <Button
                text="Clear All"
                variant="secondary"
                size="sm"
                onClick={handleClearFilters}
              />
              <Button
                text="Apply Filters"
                variant="primary"
                size="sm"
                onClick={handleApplyFilters}
              />
            </div>
          </div>
        </div>

        <DataTable
          columns={finalColumns}
          data={reportData}
          rowKey={(item: any) => String(item.id || item.productionOrderId || `${item.date}_${item.machineName}_${item.shiftName}`)}
          loading={loadingReports}
          emptyMessage="No production data found for selected filters."
          pagination={{
            currentPage: page,
            totalPages: totalPages,
            totalItems: total,
            pageSize: pageSize,
            onPageChange: (newPage) => setPage(newPage),
            onPageSizeChange: (newSize) => {
              setPageSize(newSize);
              setPage(1);
            },
            pageSizeOptions: [10, 25, 50, 100],
          }}
        />
      </div>
    </div>
  );
};

export default ProductionReportsCenter;
