import React, { useState, useEffect, useMemo, useCallback } from "react";
import { toast } from "react-toastify";
import { FaFilter, FaTrophy, FaLayerGroup, FaUsers, FaTimes } from "react-icons/fa";
import { formatDate } from "../../../utils/dateUtils";

import ViewButton from "../../../components/ui/viewbutton/ViewButton";
import CommonViewModal from "../../../components/ui/CommonViewModal/CommonViewModal";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import { productShiftRecordService } from "../../../services/productShiftRecordService";
import { useSocketSync } from "../../../hooks/useSocketSync";

interface HeldRecord {
  productShiftRecordId: string;
  productId: string;
  productName: string;
  productCode: string;
  machineId: string;
  machineName: string;
  achievedQty: number;
  targetQty: number;
  shiftId: string;
  recordedDate: string;
}

interface LeaderboardEntry {
  sNo: number;
  employeeId: string;
  empNo?: string;
  empCode?: string;
  name?: string;
  fullName?: string;
  total: number;
  records: HeldRecord[];
}

const STORAGE_KEY = "sunsea_highest_production_date_filter";

const getShiftLabel = (shiftId: string | null | undefined): string => {
  if (!shiftId) return "N/A";
  const up = String(shiftId).toUpperCase();
  if (up.includes("NIGHT") || up === "2" || up === "S2" || up.includes("EVENING")) return "Night Shift";
  return "Day Shift";
};

const HighestProductionLeaderboardPage: React.FC = () => {
  // â”€â”€ Load Initial Filter from LocalStorage â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const initialFilter = useMemo(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          startDate: parsed.startDate || "",
          endDate: parsed.endDate || "",
        };
      }
    } catch (e) {
      console.error("Failed to parse filter from localStorage:", e);
    }
    return {
      startDate: "",
      endDate: "",
    };
  }, []);

  const [startDate, setStartDate] = useState<string>(initialFilter.startDate);
  const [endDate, setEndDate] = useState<string>(initialFilter.endDate);

  const [loading, setLoading] = useState<boolean>(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [totalProductCount, setTotalProductCount] = useState<number>(0);
  const [totalRecords, setTotalRecords] = useState<number>(0);

  // View modal state
  const [selectedItem, setSelectedItem] = useState<LeaderboardEntry | null>(null);
  const [showViewModal, setShowViewModal] = useState<boolean>(false);

  // â”€â”€ Save to LocalStorage whenever Start Date or End Date changes â”€
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          startDate,
          endDate,
        })
      );
    } catch (e) {
      console.error("Failed to persist filter to localStorage:", e);
    }
  }, [startDate, endDate]);

  const handleClearFilter = () => {
    setStartDate("");
    setEndDate("");
  };

  // â”€â”€ Fetch Leaderboard Data â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const fetchLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const queryParams: { startDate?: string; endDate?: string } = {};
      if (startDate) queryParams.startDate = startDate;
      if (endDate) queryParams.endDate = endDate;

      const res = await productShiftRecordService.fetchLeaderboard(queryParams);
      const data = res?.leaderboard || [];
      setLeaderboard(data);
      setTotalProductCount(res?.totalProductCount ?? res?.totalProducts ?? 0);
      setTotalRecords(res?.totalActiveRecords || 0);
    } catch (err) {
      console.error("Failed to load highest production records:", err);
      toast.error("Failed to load highest production records");
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  // Real-time socket sync
  useSocketSync("productShiftRecord", undefined, () => {
    fetchLeaderboard();
  });

  // Open view modal for operator
  const handleOpenViewItem = (item: LeaderboardEntry) => {
    setSelectedItem(item);
    setShowViewModal(true);
  };

  // â”€â”€ Table Columns â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const columns = useMemo<DataTableColumn<LeaderboardEntry>[]>(() => [
    {
      header: "#",
      width: "70px",
      align: "center",
      render: (_row, index) => (
        <span className="text-xs font-semibold text-ink-subtle">{index + 1}</span>
      ),
    },
    {
      header: "EMP. NO",
      width: "140px",
      render: (row) => {
        const code = row.empNo || row.empCode || "N/A";
        return (
          <span className="font-mono font-bold text-ink text-xs sm:text-sm">
            {code}
          </span>
        );
      },
    },
    {
      header: "OPERATOR NAME",
      render: (row) => {
        const name = row.name || row.fullName || "Unnamed Operator";
        return (
          <span className="font-bold text-ink text-xs sm:text-sm">{name}</span>
        );
      },
    },
    {
      header: "TOTAL RECORDS",
      width: "160px",
      align: "center",
      render: (row) => (
        <span className="font-mono font-extrabold text-amber-500 dark:text-amber-400 text-xs sm:text-sm bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded-full inline-block">
          {row.total} {row.total === 1 ? "Record" : "Records"}
        </span>
      ),
    },
    {
      header: "ACTIONS",
      width: "100px",
      align: "center",
      render: (row) => (
        <div className="flex items-center justify-center">
          <ViewButton
            onClick={() => handleOpenViewItem(row)}
            title="View Held Records"
          />
        </div>
      ),
    },
  ], []);

  // Modal Section Information
  const modalSections = selectedItem
    ? [
        {
          title: "Operator Information",
          fields: [
            { label: "Employee Code", value: selectedItem.empNo || selectedItem.empCode || "N/A" },
            { label: "Operator Name", value: selectedItem.name || selectedItem.fullName || "N/A" },
            { label: "Total Records Held", value: `${selectedItem.total} Products` },
          ],
        },
      ]
    : [];

  // Modal Custom Content: Table of held records
  const modalCustomContent = selectedItem ? (
    <div className="mt-2">
      <div className="text-xs font-bold text-ink uppercase tracking-wider mb-2.5">
        Product Records Held
      </div>
      <div className="w-full border border-line rounded-xl overflow-hidden mb-2">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-card-2 border-b border-line text-ink-muted">
            <tr>
              <th className="p-3 font-semibold">#</th>
              <th className="p-3 font-semibold">PRODUCT</th>
              <th className="p-3 font-semibold text-right">RECORD OUTPUT</th>
              <th className="p-3 font-semibold">MACHINE</th>
              <th className="p-3 font-semibold">SHIFT</th>
              <th className="p-3 font-semibold">DATE</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-card">
            {selectedItem.records.map((rec, idx) => (
              <tr key={rec.productShiftRecordId || idx} className="hover:bg-card-2/50 transition-colors">
                <td className="p-3 text-ink-subtle">{idx + 1}</td>
                <td className="p-3 font-semibold text-ink">{rec.productName}</td>
                <td className="p-3 text-right font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                  {Number(rec.achievedQty).toLocaleString()} PCS
                </td>
                <td className="p-3 text-ink">
                  {rec.machineName} <span className="text-ink-subtle font-mono text-[11px]">({rec.machineId})</span>
                </td>
                <td className="p-3 text-ink-muted">{getShiftLabel(rec.shiftId)}</td>
                <td className="p-3 text-ink-muted font-mono">{rec.recordedDate ? formatDate(rec.recordedDate) : "N/A"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  ) : null;

  return (
    <div className="w-full flex-1 flex flex-col min-h-0 ">
      <div className="w-full flex-1 flex flex-col bg-card rounded-2xl shadow-sm border border-line overflow-hidden min-h-[calc(100vh-140px)]">
        
        {/* â”€â”€ Page Header + Start Date & End Date Filters â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-3.5 border-b border-line">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20">
              <FaTrophy size={16} />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink m-0">Highest Production List</h2>
              <p className="text-[11px] text-ink-subtle m-0">Operator shift achievement records and leaderboards</p>
            </div>
          </div>

          {/* Start Date & End Date Pickers */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* Start Date Picker */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-ink-subtle uppercase">Start Date:</span>
              <div className="w-40">
                <DatePickerCalendar
                  name="startDate"
                  value={startDate}
                  placeholder="Select start date"
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
            </div>

            {/* End Date Picker */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-ink-subtle uppercase">End Date:</span>
              <div className="w-40">
                <DatePickerCalendar
                  name="endDate"
                  value={endDate}
                  placeholder="Select end date"
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>

            {/* Clear button if active filter */}
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={handleClearFilter}
                title="Clear date filter (show all records)"
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-ink-subtle hover:text-rose-500 hover:bg-rose-500/10 rounded-xl border border-line-soft transition-colors cursor-pointer"
              >
                <FaTimes size={11} />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* â”€â”€ Stats Summary Bar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div className="px-5 py-2.5 bg-card-2 border-b border-line flex items-center justify-between text-xs text-ink-muted flex-wrap gap-3">
          <div className="flex items-center gap-6 flex-wrap">
            <span className="flex items-center gap-1.5">
              <FaLayerGroup className="text-ink-subtle" size={12} />
              <span>Total Product Count:</span>
              <strong className="font-bold text-ink">{totalProductCount}</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <FaTrophy className="text-amber-500" size={12} />
              <span>Total Products Tracked:</span>
              <strong className="font-bold text-ink">{totalRecords}</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <FaUsers className="text-primary" size={12} />
              <span>Active Record Holders:</span>
              <strong className="font-bold text-ink">{leaderboard.length}</strong>
            </span>
          </div>

          <div className="text-[11px] text-ink-subtle flex items-center gap-1.5">
            <FaFilter size={10} className="text-primary" />
            <span>
              Active Filter:{" "}
              <strong className="text-ink font-semibold">
                {!startDate && !endDate
                  ? "All Records (No Date Filter)"
                  : startDate && endDate && startDate === endDate
                  ? `Single Day (${formatDate(startDate)})`
                  : startDate && endDate
                  ? `${formatDate(startDate)} â€“ ${formatDate(endDate)}`
                  : startDate
                  ? `From ${formatDate(startDate)}`
                  : `Until ${formatDate(endDate)}`}
              </strong>
            </span>
          </div>
        </div>

        {/* â”€â”€ DataTable â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div className="flex-1 min-h-0 flex flex-col outline-none">
          <DataTable
            columns={columns}
            data={leaderboard}
            rowKey={(item) => item.employeeId}
            loading={loading}
            emptyMessage="No highest production records found for the selected date range."
            className="border-0 rounded-none shadow-none"
            onRowClick={(item) => handleOpenViewItem(item)}
          />
        </div>
      </div>

      {/* â”€â”€ Operator Record Details Modal (CommonViewModal) â”€â”€â”€â”€â”€â”€â”€ */}
      <CommonViewModal
        show={showViewModal}
        onHide={() => {
          setShowViewModal(false);
          setSelectedItem(null);
        }}
        modalTitle="Highest Production Record Details"
        headerTitle={selectedItem ? (selectedItem.name || selectedItem.fullName || "Operator") : ""}
        headerSubtitle={selectedItem ? `Employee Code: ${selectedItem.empNo || selectedItem.empCode || "N/A"}` : ""}
        sections={modalSections}
        customContent={modalCustomContent}
        size="xl"
      />
    </div>
  );
};

export default HighestProductionLeaderboardPage;

