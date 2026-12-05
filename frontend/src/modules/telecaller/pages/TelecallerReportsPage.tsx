import React, { useState, useEffect, useCallback, useMemo } from "react";
import { toast } from "react-toastify";
import { FaFileExcel, FaChartLine } from "react-icons/fa";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import CustomButton from "../../../components/ui/Button/Button";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import ExportCSVButton, { type CSVColumn } from "../../../components/ui/ExportCSVButton/ExportCSVButton";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import { useAppSelector } from "../../../hooks/reduxHooks";
import { usePermission } from "../../../hooks/usePermission";
import { telecallerService } from "../../../services/telecallerService";
import { formatDate, formatDateDMY } from "../../../utils/dateUtils";
import { exportToExcel } from "../../../utils/exportToExcel";
import {
  CALL_STATUS_OPTIONS,
  type Telecaller,
  type TelecallerReportRow,
} from "../../../types/telecaller.types";
import TelecallerTabs from "../components/TelecallerTabs";

type DatePreset = "daily" | "weekly" | "monthly" | "custom";

function toYMD(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getPresetDates(preset: DatePreset): { start: string; end: string } {
  const now = new Date();
  if (preset === "daily") {
    const today = toYMD(now);
    return { start: today, end: today };
  }
  if (preset === "weekly") {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { start: toYMD(start), end: toYMD(now) };
  }
  if (preset === "monthly") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start: toYMD(start), end: toYMD(end) };
  }
  return { start: "", end: "" };
}

function extractMobile(mobile: any): string {
  if (!mobile) return "";
  if (typeof mobile === "string") return mobile;
  if (Array.isArray(mobile) && mobile.length > 0) return mobile[0]?.number || "";
  return "";
}

export const TelecallerReportsPage: React.FC = () => {
  const { user } = useAppSelector((state) => state.auth);
  const { can, isSuperAdmin } = usePermission();
  const canExport = can("telecaller-reports.export");

  const [preset, setPreset] = useState<DatePreset>("monthly");
  const initialRange = useMemo(() => getPresetDates("monthly"), []);
  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);

  const [telecallers, setTelecallers] = useState<Telecaller[]>([]);
  const [selectedTelecallerId, setSelectedTelecallerId] = useState("all");
  const [callStatus, setCallStatus] = useState("all");
  const [followUpStatus, setFollowUpStatus] = useState("all");
  const [search, setSearch] = useState("");

  const [rows, setRows] = useState<TelecallerReportRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isSuperAdmin) {
      telecallerService
        .getAll({ pageSize: 200 })
        .then((res) => setTelecallers(res.data || []))
        .catch(() => {});
    }
  }, [isSuperAdmin]);

  const handlePresetChange = (val: DatePreset) => {
    setPreset(val);
    if (val !== "custom") {
      const range = getPresetDates(val);
      setStartDate(range.start);
      setEndDate(range.end);
    }
  };

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const data = await telecallerService.getReports({
        telecallerId: isSuperAdmin ? selectedTelecallerId : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        callStatus,
        followUpStatus,
        search: search || undefined,
      });
      setRows(data);
    } catch {
      toast.error("Failed to fetch telecaller report");
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedTelecallerId, startDate, endDate, callStatus, followUpStatus, search]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const csvColumns = useMemo<CSVColumn<TelecallerReportRow>[]>(
    () => [
      { header: "DATE RANGE", accessor: () => `${startDate || "All"} to ${endDate || "All"}` },
      { header: "CUSTOMER CODE", accessor: (r) => r.customerCode },
      { header: "CUSTOMER NAME", accessor: (r) => r.customerName },
      { header: "CUSTOMER MOBILE", accessor: (r) => extractMobile(r.customerMobile) },
      { header: "TELECALLER NAME", accessor: (r) => r.telecallerName },
      { header: "CALL DATE", accessor: (r) => (r.calledAt ? `="${formatDateDMY(r.calledAt)}"` : "") },
      {
        header: "CALL TIME",
        accessor: (r) =>
          r.calledAt
            ? new Date(r.calledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            : "",
      },
      { header: "CALL STATUS", accessor: (r) => r.callStatus.replace(/_/g, " ") },
      { header: "CALL PURPOSE", accessor: (r) => r.callPurpose },
      { header: "CALL OUTCOME", accessor: (r) => r.callOutcome },
      { header: "CALL NOTES", accessor: (r) => r.callNotes },
      {
        header: "FOLLOW-UP DATE",
        accessor: (r) => (r.followUpDate ? `="${formatDateDMY(r.followUpDate)}"` : ""),
      },
      { header: "FOLLOW-UP STATUS", accessor: (r) => r.followUpStatus },
    ],
    [startDate, endDate]
  );

  const handleExcelExport = () => {
    if (rows.length === 0) {
      toast.info("No data available to export.");
      return;
    }

    const selectedTc =
      isSuperAdmin && selectedTelecallerId !== "all"
        ? telecallers.find((t) => t.id === selectedTelecallerId)?.employee?.fullName || selectedTelecallerId
        : isSuperAdmin
          ? "All Telecallers"
          : user?.fullName || "My Records";

    exportToExcel({
      data: rows,
      filename: `telecaller-report-${startDate || "all"}-to-${endDate || "all"}.xls`,
      sheetName: "Telecaller Report",
      metaRows: [
        { label: "Report", value: "Telecaller Call & Follow-up Report" },
        { label: "Report Type", value: preset.toUpperCase() },
        { label: "Date Range", value: `${startDate || "Start"} to ${endDate || "End"}` },
        { label: "Telecaller", value: selectedTc },
        { label: "Generated At", value: new Date().toLocaleString() },
      ],
      columns: [
        { header: "Customer Code", accessor: (r) => r.customerCode },
        { header: "Customer Name", accessor: (r) => r.customerName },
        { header: "Customer Mobile", accessor: (r) => extractMobile(r.customerMobile) },
        { header: "Telecaller Name", accessor: (r) => r.telecallerName },
        { header: "Call Date", accessor: (r) => (r.calledAt ? formatDateDMY(r.calledAt) : "") },
        {
          header: "Call Time",
          accessor: (r) =>
            r.calledAt
              ? new Date(r.calledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : "",
        },
        { header: "Call Status", accessor: (r) => r.callStatus.replace(/_/g, " ") },
        { header: "Call Purpose", accessor: (r) => r.callPurpose },
        { header: "Call Outcome", accessor: (r) => r.callOutcome },
        { header: "Call Notes", accessor: (r) => r.callNotes },
        {
          header: "Follow-up Date",
          accessor: (r) => (r.followUpDate ? formatDateDMY(r.followUpDate) : ""),
        },
        { header: "Follow-up Status", accessor: (r) => r.followUpStatus },
      ],
    });
  };

  const columns: DataTableColumn<TelecallerReportRow>[] = [
    { header: "#", width: "50px", render: (_r, idx) => idx + 1 },
    {
      header: "CALL DATE & TIME",
      render: (r) => (
        <div>
          <div className="font-medium text-ink">{formatDate(r.calledAt)}</div>
          <div className="text-xs text-ink-subtle">
            {new Date(r.calledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </div>
        </div>
      ),
    },
    {
      header: "CUSTOMER",
      render: (r) => (
        <div>
          <div className="font-semibold text-ink">{r.customerName}</div>
          <div className="text-xs text-ink-subtle">{r.customerCode}</div>
        </div>
      ),
    },
    { header: "TELECALLER", accessor: "telecallerName" },
    {
      header: "CALL STATUS",
      render: (r) => <StatusBadge status={r.callStatus.replace(/_/g, " ")} />,
    },
    { header: "NOTES", render: (r) => <span className="line-clamp-2 max-w-xs text-xs">{r.callNotes || "—"}</span> },
    {
      header: "FOLLOW-UP DATE",
      render: (r) => (r.followUpDate ? formatDate(r.followUpDate) : "—"),
    },
    {
      header: "FOLLOW-UP STATUS",
      render: (r) => <StatusBadge status={r.followUpStatus} />,
    },
  ];

  return (
    <div>
      <TelecallerTabs />
      <div className="w-full px-4 pb-5 sm:px-5">
        <div className="w-full bg-card rounded-b-2xl shadow-sm border-x border-b border-line overflow-hidden">
          <div className="shrink-0 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 px-5 py-3.5 border-b border-line">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-ink">Telecaller Reports & Export</h2>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-card-2 text-ink-subtle border border-line-soft">
                {rows.length}
              </span>
            </div>

            {canExport && (
              <div className="flex items-center gap-2">
                <ExportCSVButton
                  data={rows}
                  columns={csvColumns}
                  filename={`telecaller-report-${startDate || "all"}-to-${endDate || "all"}.csv`}
                  text="Export CSV"
                />
                <CustomButton
                  variant="primary"
                  icon={FaFileExcel}
                  text="Export Excel"
                  onClick={handleExcelExport}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-2.5 border-b border-line bg-card-2/40 px-5 py-3">
            <div className="w-44">
              <SelectInput
                label="Report Period"
                name="preset"
                value={preset}
                noMargin
                onChange={(e) => handlePresetChange(e.target.value as DatePreset)}
                options={[
                  { value: "daily", label: "Daily (Today)" },
                  { value: "weekly", label: "Weekly (Last 7 Days)" },
                  { value: "monthly", label: "Monthly (This Month)" },
                  { value: "custom", label: "Custom Date Range" },
                ]}
              />
            </div>
            <div className="w-36">
              <DatePickerCalendar
                label="From Date"
                name="startDate"
                value={startDate}
                onChange={(e) => {
                  setPreset("custom");
                  setStartDate(e.target.value);
                }}
              />
            </div>
            <div className="w-36">
              <DatePickerCalendar
                label="To Date"
                name="endDate"
                value={endDate}
                onChange={(e) => {
                  setPreset("custom");
                  setEndDate(e.target.value);
                }}
              />
            </div>
            {isSuperAdmin && (
              <div className="w-48">
                <SelectInput
                  label="Telecaller"
                  name="telecallerId"
                  value={selectedTelecallerId}
                  noMargin
                  onChange={(e) => setSelectedTelecallerId(e.target.value)}
                  options={[
                    { value: "all", label: "All Telecallers" },
                    ...telecallers.map((t) => ({
                      value: t.id,
                      label: t.employee?.fullName || t.telecallerCode,
                    })),
                  ]}
                />
              </div>
            )}
            <div className="w-40">
              <SelectInput
                label="Call Status"
                name="callStatus"
                value={callStatus}
                noMargin
                onChange={(e) => setCallStatus(e.target.value)}
                options={[{ value: "all", label: "All Call Status" }, ...CALL_STATUS_OPTIONS]}
              />
            </div>
            <div className="w-40">
              <SelectInput
                label="Follow-up Status"
                name="followUpStatus"
                value={followUpStatus}
                noMargin
                onChange={(e) => setFollowUpStatus(e.target.value)}
                options={[
                  { value: "all", label: "All Follow-ups" },
                  { value: "PENDING", label: "Pending" },
                  { value: "OVERDUE", label: "Overdue" },
                  { value: "COMPLETED", label: "Completed" },
                  { value: "NONE", label: "No Follow-up" },
                ]}
              />
            </div>
            <div className="w-52">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, notes..."
              />
            </div>
          </div>

          <DataTable
            columns={columns}
            data={rows}
            rowKey={(r) => r.id}
            loading={loading}
            emptyMessage="No records match the selected filters."
          />
        </div>
      </div>
    </div>
  );
};

export default TelecallerReportsPage;
