import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  FaPhoneAlt,
  FaHistory,
  FaUsers,
  FaPhoneVolume,
  FaPhoneSlash,
  FaCalendarAlt,
  FaCheckCircle,
  FaClock,
  FaExclamationTriangle,
  FaFileExcel,
  FaCheck,
  FaPlus,
  FaEdit,
  FaEye,
  FaArrowLeft,
} from "react-icons/fa";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import CustomButton from "../../../components/ui/Button/Button";
import IconButton from "../../../components/ui/IconButton/IconButton";
import EditButton from "../../../components/ui/EditButton/EditButton";
import FilterPopover from "../../../components/ui/FilterPopover/FilterPopover";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import { useAppSelector } from "../../../hooks/reduxHooks";
import { usePermission } from "../../../hooks/usePermission";
import { usePageShortcuts } from "../../../hooks/usePageShortcuts";
import { useInfiniteList } from "../../../hooks/useInfiniteList";
import { useSocket } from "../../../providers/SocketProvider";
import { telecallerService } from "../../../services/telecallerService";
import { formatDate, formatDateDMY } from "../../../utils/dateUtils";
import { exportToExcel } from "../../../utils/exportToExcel";
import {
  CALL_STATUS_OPTIONS,
  type Telecaller,
  type TelecallerCallLog,
  type TelecallerFollowUp,
  type TelecallerDashboardResponse,
  type TelecallerReportRow,
} from "../../../types/telecaller.types";
import CallHistoryTimelineModal from "../components/CallHistoryTimelineModal";
import TelecallerTabs from "../components/TelecallerTabs";

type DatePreset = "daily" | "weekly" | "monthly" | "all" | "custom";
type ViewMode = "calls" | "pending";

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
  if (!mobile) return "—";
  if (typeof mobile === "string") return mobile;
  if (Array.isArray(mobile) && mobile.length > 0) return mobile[0]?.number || "—";
  return "—";
}

export const TelecallerWorkspacePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAppSelector((state) => state.auth);
  const { can, isSuperAdmin } = usePermission();
  const canCreateCall = can("telecaller-calls.create");
  const canEditFollowUp = can("telecaller-followups.edit");
  const canExport = can("telecaller-reports.export") || can("telecaller-calls.export");
  const { socket } = useSocket();

  const [telecallers, setTelecallers] = useState<Telecaller[]>([]);
  const [selectedTelecallerId, setSelectedTelecallerId] = useState<string>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("calls");
  const [callStatusFilter, setCallStatusFilter] = useState<string>("all");
  const [preset, setPreset] = useState<DatePreset>("daily");
  const initialRange = useMemo(() => getPresetDates("daily"), []);
  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [search, setSearch] = useState("");

  // Draft filter states for FilterPopover
  const [draftPreset, setDraftPreset] = useState<DatePreset>("daily");
  const [draftStartDate, setDraftStartDate] = useState(initialRange.start);
  const [draftEndDate, setDraftEndDate] = useState(initialRange.end);
  const [draftCallStatus, setDraftCallStatus] = useState("all");
  const [draftTelecallerId, setDraftTelecallerId] = useState("all");

  const [dashboard, setDashboard] = useState<TelecallerDashboardResponse | null>(null);
  const [followUps, setFollowUps] = useState<TelecallerFollowUp[]>([]);
  const [loading, setLoading] = useState(false);

  const [historyCustomerId, setHistoryCustomerId] = useState<string | null>(null);

  useEffect(() => {
    if (isSuperAdmin) {
      telecallerService
        .getAll({ pageSize: 200 })
        .then((res) => setTelecallers(res.data || []))
        .catch(() => {});
    }
  }, [isSuperAdmin]);

  const handleDraftPresetChange = (val: DatePreset) => {
    setDraftPreset(val);
    if (val !== "custom") {
      const range = getPresetDates(val);
      setDraftStartDate(range.start);
      setDraftEndDate(range.end);
    }
  };

  const handleApplyFilters = () => {
    setPreset(draftPreset);
    setStartDate(draftStartDate);
    setEndDate(draftEndDate);
    setCallStatusFilter(draftCallStatus);
    setSelectedTelecallerId(draftTelecallerId);
  };

  const handleClearFilters = () => {
    const daily = getPresetDates("daily");
    setPreset("daily");
    setStartDate(daily.start);
    setEndDate(daily.end);
    setCallStatusFilter("all");
    setSelectedTelecallerId("all");
    setDraftPreset("daily");
    setDraftStartDate(daily.start);
    setDraftEndDate(daily.end);
    setDraftCallStatus("all");
    setDraftTelecallerId("all");
  };

  const activeFilterCount =
    (preset !== "daily" ? 1 : 0) +
    (callStatusFilter !== "all" ? 1 : 0) +
    (isSuperAdmin && selectedTelecallerId !== "all" ? 1 : 0);

  const showTeamDirectory = isSuperAdmin && selectedTelecallerId === "all";

  const callsFetcher = useCallback(async (page: number, pageSize: number) => {
    if (showTeamDirectory || viewMode !== "calls") {
      return { data: [], total: 0 };
    }
    const tcParam = isSuperAdmin ? selectedTelecallerId : undefined;
    const callsRes = await telecallerService.getCalls({
      telecallerId: tcParam,
      callStatus: callStatusFilter !== "all" ? callStatusFilter : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
      page,
      pageSize,
    });
    return {
      data: callsRes.data || [],
      total: callsRes.pagination?.total ?? (callsRes.data?.length || 0),
    };
  }, [showTeamDirectory, viewMode, isSuperAdmin, selectedTelecallerId, callStatusFilter, startDate, endDate, search]);

  const {
    items: calls,
    total: callTotalItems,
    loading: callsLoading,
    loadingMore: callsLoadingMore,
    hasMore: callsHasMore,
    loadMore: loadMoreCalls,
    refresh: refreshCalls,
  } = useInfiniteList({
    fetcher: callsFetcher,
    resetKey: `${showTeamDirectory}:${viewMode}:${selectedTelecallerId}:${callStatusFilter}:${startDate}:${endDate}:${search}`,
    enabled: !showTeamDirectory && viewMode === "calls",
  });

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const tcParam = isSuperAdmin ? selectedTelecallerId : undefined;
      const [dashRes, fuRes] = await Promise.all([
        telecallerService.getDashboard({
          telecallerId: tcParam,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
        !showTeamDirectory && viewMode !== "calls"
          ? telecallerService.getFollowUps({
              telecallerId: tcParam,
              tab: viewMode,
              startDate: preset === "custom" ? startDate || undefined : undefined,
              endDate: preset === "custom" ? endDate || undefined : undefined,
              search: search || undefined,
            })
          : Promise.resolve([]),
      ]);
      setDashboard(dashRes);
      setFollowUps(fuRes);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load telecaller workspace");
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedTelecallerId, showTeamDirectory, startDate, endDate, search, viewMode, preset]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const reloadAll = useCallback(() => {
    fetchAll();
    if (!showTeamDirectory && viewMode === "calls") {
      refreshCalls();
    }
  }, [fetchAll, refreshCalls, showTeamDirectory, viewMode]);

  usePageShortcuts({
    onNew: () => canCreateCall && navigate("/telecallers/calls/create"),
    onRefresh: reloadAll,
  });

  useEffect(() => {
    if (!socket) return;
    socket.on("telecaller:callLogged", reloadAll);
    socket.on("telecaller:followUpUpdated", reloadAll);
    return () => {
      socket.off("telecaller:callLogged", reloadAll);
      socket.off("telecaller:followUpUpdated", reloadAll);
    };
  }, [socket, reloadAll]);

  const canEditCall = can("telecaller-calls.edit");

  const fetchReportForExport = useCallback(async (): Promise<TelecallerReportRow[]> => {
    return telecallerService.getReports({
      telecallerId: isSuperAdmin ? selectedTelecallerId : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      callStatus: callStatusFilter !== "all" ? callStatusFilter : undefined,
      followUpStatus:
        viewMode === "pending"
          ? "PENDING"
          : undefined,
      search: search || undefined,
    });
  }, [isSuperAdmin, selectedTelecallerId, startDate, endDate, callStatusFilter, viewMode, search]);

  const handleExcelExport = async () => {
    try {
      const exportRows = await fetchReportForExport();
      if (exportRows.length === 0) {
        toast.info("No call records available to export for the selected filters.");
        return;
      }

      const selectedTc =
        isSuperAdmin && selectedTelecallerId !== "all"
          ? telecallers.find((t) => t.id === selectedTelecallerId)?.employee?.fullName || selectedTelecallerId
          : isSuperAdmin
            ? "All Telecallers"
            : user?.fullName || "My Records";

      exportToExcel({
        data: exportRows,
        filename: `telecaller-report-${startDate || "all"}-to-${endDate || "all"}.xls`,
        sheetName: "Telecaller Report",
        metaRows: [
          { label: "Report", value: "Telecaller Call & Follow-up Report" },
          { label: "Period", value: preset.toUpperCase() },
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
    } catch {
      toast.error("Failed to export Excel");
    }
  };

  const handleQuickComplete = async (fu: TelecallerFollowUp) => {
    try {
      await telecallerService.completeFollowUp(fu.id);
      toast.success("Follow-up marked as completed");
      fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to complete follow-up");
    }
  };

  const m = dashboard?.metrics;
  const kpiCards = [
    { label: "Total Customers", value: m?.totalCustomers ?? 0, icon: <FaUsers className="text-blue-500" /> },
    { label: "Total Calls", value: m?.totalCalls ?? 0, icon: <FaPhoneAlt className="text-indigo-500" /> },
    { label: "Answered", value: m?.answeredCalls ?? 0, icon: <FaPhoneVolume className="text-emerald-500" /> },
    { label: "Unanswered", value: m?.unansweredCalls ?? 0, icon: <FaPhoneSlash className="text-amber-500" /> },
    { label: "Follow-ups", value: m?.followUps ?? 0, icon: <FaCalendarAlt className="text-sky-500" /> },
    { label: "Completed F/U", value: m?.completedFollowUps ?? 0, icon: <FaCheckCircle className="text-green-500" /> },
    { label: "Pending F/U", value: m?.pendingFollowUps ?? 0, icon: <FaClock className="text-orange-500" /> },
    { label: "Overdue F/U", value: m?.overdueFollowUps ?? 0, icon: <FaExclamationTriangle className="text-red-500" /> },
  ];

  const callColumns: DataTableColumn<TelecallerCallLog>[] = [
    { header: "#", width: "50px", render: (_r, idx) => idx + 1 },
    {
      header: "DATE & TIME",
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
          <div className="font-semibold text-ink">
            {r.customer?.displayName || r.customer?.firmName}
          </div>
          <div className="text-xs text-ink-subtle">{r.customer?.customerCode}</div>
        </div>
      ),
    },
    {
      header: "MOBILE",
      render: (r) => {
        const mob = extractMobile(r.customer?.mobile);
        return mob !== "—" ? (
          <a href={`tel:${mob}`} className="font-medium text-accent hover:underline">
            {mob}
          </a>
        ) : (
          "—"
        );
      },
    },
    ...(isSuperAdmin
      ? [
          {
            header: "TELECALLER",
            render: (r: TelecallerCallLog) => (
              <span className="text-xs font-medium text-ink">
                {r.telecaller?.employee?.fullName || r.telecaller?.telecallerCode || "—"}
              </span>
            ),
          },
        ]
      : []),
    {
      header: "CALL STATUS",
      render: (r) => <StatusBadge status={r.callStatus.replace(/_/g, " ")} />,
    },
    {
      header: "PURPOSE & OUTCOME",
      render: (r) => (
        <div className="text-xs">
          <div className="font-semibold text-ink">{r.callPurpose}</div>
          {r.callOutcome && <div className="text-ink-subtle">{r.callOutcome}</div>}
        </div>
      ),
    },
    {
      header: "NOTES",
      render: (r) => (
        <span className="line-clamp-2 max-w-xs text-xs text-ink-subtle">{r.callNotes || "—"}</span>
      ),
    },
    {
      header: "FOLLOW-UP",
      render: (r) => {
        const fu = r.triggeredFollowUps?.[0];
        return fu ? (
          <div className="text-xs">
            <div className="font-medium text-ink">{formatDate(fu.scheduledAt)}</div>
            <StatusBadge status={fu.status} />
          </div>
        ) : (
          <span className="text-xs text-ink-subtle">—</span>
        );
      },
    },
    {
      header: "ACTIONS",
      align: "right",
      render: (r) => (
        <div className="flex items-center justify-end gap-2">
          {r.editHistory && r.editHistory.length > 1 && (
            <IconButton
              icon={FaEye}
              title="View Edit History"
              onClick={() =>
                navigate("/audit-history", {
                  state: {
                    editHistory: r.editHistory,
                    title: `Call Log (${r.callPurpose})`,
                    backUrl: "/telecallers/workspace",
                  },
                })
              }
            />
          )}
          <IconButton
            icon={FaHistory}
            title="View Customer History"
            onClick={() => setHistoryCustomerId(r.customerId)}
          />
          {canEditCall && (
            <EditButton
              onClick={() =>
                navigate("/telecallers/calls/create", {
                  state: { editingCall: r },
                })
              }
            />
          )}
        </div>
      ),
    },
  ];

  const followUpColumns: DataTableColumn<TelecallerFollowUp>[] = [
    { header: "#", width: "50px", render: (_r, idx) => idx + 1 },
    {
      header: "SCHEDULED AT",
      render: (r) => (
        <div className="flex items-center gap-1.5">
          {r.isOverdue && <FaExclamationTriangle className="text-red-500" title="Overdue" />}
          <div>
            <div className="font-semibold text-ink">{formatDate(r.scheduledAt)}</div>
            <div className="text-xs text-ink-subtle">
              {new Date(r.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </div>
          </div>
        </div>
      ),
    },
    {
      header: "CUSTOMER",
      render: (r) => (
        <div>
          <div className="font-semibold text-ink">
            {r.customer?.displayName || r.customer?.firmName}
          </div>
          <div className="text-xs text-ink-subtle">{r.customer?.customerCode}</div>
        </div>
      ),
    },
    ...(isSuperAdmin
      ? [
          {
            header: "TELECALLER",
            render: (r: TelecallerFollowUp) =>
              r.telecaller?.employee?.fullName || r.telecaller?.telecallerCode || "—",
          },
        ]
      : []),
    {
      header: "NOTES",
      render: (r) => (
        <span className="line-clamp-2 max-w-xs text-xs text-ink-subtle">{r.notes || "—"}</span>
      ),
    },
    {
      header: "STATUS",
      render: (r) => <StatusBadge status={r.isOverdue ? "OVERDUE" : r.status} />,
    },
    {
      header: "ACTIONS",
      align: "right",
      render: (r) =>
        r.status === "PENDING" && canEditFollowUp ? (
          <div className="flex items-center justify-end gap-2">
            <CustomButton
              variant="primary"
              size="sm"
              icon={FaPhoneAlt}
              text="Log Callback"
              onClick={() =>
                navigate("/telecallers/calls/create", {
                  state: {
                    prefillCustomerId: r.customer?.id,
                    telecallerId: r.telecallerId,
                    followUpIdToResolve: r.id,
                  },
                })
              }
            />
            <CustomButton
              variant="secondary"
              size="sm"
              icon={FaCheck}
              text="Complete"
              onClick={() => handleQuickComplete(r)}
            />
          </div>
        ) : (
          <span className="text-xs text-ink-subtle">
            {r.completedAt ? `Done ${formatDate(r.completedAt)}` : "—"}
          </span>
        ),
    },
  ];

  const filteredTeamPerformance = useMemo(() => {
    const list = dashboard?.teamPerformance || [];
    if (!search.trim()) return list;
    const term = search.trim().toLowerCase();
    return list.filter(
      (t) =>
        t.telecallerName?.toLowerCase().includes(term) ||
        t.telecallerCode?.toLowerCase().includes(term)
    );
  }, [dashboard?.teamPerformance, search]);

  const teamColumns: DataTableColumn<TelecallerDashboardResponse["teamPerformance"][0]>[] = [
    { header: "CODE", accessor: "telecallerCode" },
    {
      header: "TELECALLER",
      render: (r) => <span className="font-semibold text-ink">{r.telecallerName}</span>,
    },
    { header: "TOTAL CALLS", align: "center", accessor: "totalCalls" },
    { header: "ANSWERED", align: "center", accessor: "answeredCalls" },
    { header: "UNANSWERED", align: "center", accessor: "unansweredCalls" },
    { header: "ANSWER RATE", align: "center", render: (r) => `${r.answerRate}%` },
    { header: "PENDING F/U", align: "center", accessor: "pendingFollowUps" },
    { header: "OVERDUE F/U", align: "center", accessor: "overdueFollowUps" },
    { header: "COMPLETED F/U", align: "center", accessor: "completedFollowUps" },
    { header: "STATUS", render: (r) => <StatusBadge status={r.status} /> },
    {
      header: "ACTIONS",
      align: "right",
      render: (r) => (
        <CustomButton
          variant="primary"
          size="sm"
          icon={FaPhoneAlt}
          text="View Calls"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedTelecallerId(r.telecallerId);
            setSearch("");
          }}
        />
      ),
    },
  ];

  return (
    <div>
      <TelecallerTabs />
      <div className="w-full p-4 sm:p-5 space-y-4">
        {/* Top Dashboard KPI Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {kpiCards.map((c) => (
            <div
              key={c.label}
              className="rounded-xl border border-line bg-card p-3 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle truncate">
                  {c.label}
                </span>
                <span className="text-sm shrink-0">{c.icon}</span>
              </div>
              <div className="mt-1.5 text-xl font-bold text-ink">{c.value}</div>
            </div>
          ))}
        </div>

        {/* Main Unified Card */}
        <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden">
          <div className="shrink-0 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-3 px-5 py-3.5 border-b border-line">
            <div className="flex flex-wrap items-center gap-2.5">
              {isSuperAdmin && !showTeamDirectory && (
                <CustomButton
                  variant="secondary"
                  size="sm"
                  icon={FaArrowLeft}
                  text="All Telecallers"
                  onClick={() => {
                    setSelectedTelecallerId("all");
                    setSearch("");
                  }}
                />
              )}
              <h2 className="text-base font-bold text-ink">
                {showTeamDirectory ? "Telecallers" : "Telecaller Management"}
              </h2>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-card-2 text-ink-subtle border border-line-soft">
                {showTeamDirectory
                  ? filteredTeamPerformance.length
                  : viewMode === "calls"
                    ? callTotalItems
                    : followUps.length}
              </span>

              {!showTeamDirectory && (
                <div className="flex flex-wrap gap-1.5 sm:ml-2">
                  {(
                    [
                      { id: "calls", label: "Call Logs" },
                      { id: "pending", label: "Follow-ups" },
                    ] as const
                  ).map((t) => (
                    <CustomButton
                      key={t.id}
                      variant={viewMode === t.id ? "primary" : "secondary"}
                      size="sm"
                      text={t.label}
                      onClick={() => setViewMode(t.id)}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {isSuperAdmin && (
                <div className="w-56">
                  <SelectInput
                    name="telecallerSelector"
                    value={selectedTelecallerId}
                    noMargin
                    onChange={(e) => {
                      setSelectedTelecallerId(e.target.value);
                      setSearch("");
                    }}
                    options={[
                      { value: "all", label: "All Telecallers" },
                      ...telecallers.map((t) => ({
                        value: t.id,
                        label: `${t.employee?.fullName || t.telecallerCode} (${t.telecallerCode})`,
                      })),
                    ]}
                  />
                </div>
              )}

              <div className="w-56 sm:w-64">
                <SearchInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={showTeamDirectory ? "Search telecaller..." : "Search customer..."}
                />
              </div>

              <FilterPopover
                activeFilterCount={activeFilterCount}
                hasActiveFilters={activeFilterCount > 0}
                onOpen={() => {
                  setDraftPreset(preset);
                  setDraftStartDate(startDate);
                  setDraftEndDate(endDate);
                  setDraftCallStatus(callStatusFilter);
                  setDraftTelecallerId(selectedTelecallerId);
                }}
                onApply={handleApplyFilters}
                onClear={handleClearFilters}
              >
                <div className="space-y-3">
                  <SelectInput
                    label="REPORT PERIOD"
                    name="draftPreset"
                    value={draftPreset}
                    noMargin
                    onChange={(e) => handleDraftPresetChange(e.target.value as DatePreset)}
                    options={[
                      { value: "daily", label: "Daily (Today)" },
                      { value: "weekly", label: "Weekly (7 Days)" },
                      { value: "monthly", label: "Monthly" },
                      { value: "all", label: "All Time" },
                      { value: "custom", label: "Custom Date Range" },
                    ]}
                  />
                  <DatePickerCalendar
                    label="FROM DATE"
                    name="draftStartDate"
                    value={draftStartDate}
                    placeholder="dd-mm-yyyy"
                    onChange={(e) => {
                      setDraftPreset("custom");
                      setDraftStartDate(e.target.value);
                    }}
                  />
                  <DatePickerCalendar
                    label="TO DATE"
                    name="draftEndDate"
                    value={draftEndDate}
                    placeholder="dd-mm-yyyy"
                    onChange={(e) => {
                      setDraftPreset("custom");
                      setDraftEndDate(e.target.value);
                    }}
                  />
                  <SelectInput
                    label="CALL STATUS"
                    name="draftCallStatus"
                    value={draftCallStatus}
                    noMargin
                    onChange={(e) => setDraftCallStatus(e.target.value)}
                    options={[{ value: "all", label: "All Call Status" }, ...CALL_STATUS_OPTIONS]}
                  />
                  {isSuperAdmin && (
                    <SelectInput
                      label="TELECALLER"
                      name="draftTelecallerId"
                      value={draftTelecallerId}
                      noMargin
                      onChange={(e) => setDraftTelecallerId(e.target.value)}
                      options={[
                        { value: "all", label: "All Telecallers" },
                        ...telecallers.map((t) => ({
                          value: t.id,
                          label: `${t.employee?.fullName || t.telecallerCode} (${t.telecallerCode})`,
                        })),
                      ]}
                    />
                  )}
                </div>
              </FilterPopover>

              {canCreateCall && (
                <CustomButton
                  variant="primary"
                  size="sm"
                  icon={FaPlus}
                  text="New Call"
                  onClick={() => navigate("/telecallers/calls/create")}
                />
              )}
              {canExport && (
                <CustomButton
                  variant="secondary"
                  size="sm"
                  icon={FaFileExcel}
                  text="Export Excel"
                  onClick={handleExcelExport}
                />
              )}
            </div>
          </div>

          {showTeamDirectory ? (
            <DataTable
              columns={teamColumns}
              data={filteredTeamPerformance}
              rowKey={(r) => r.telecallerId}
              loading={loading}
              onRowClick={(r) => {
                setSelectedTelecallerId(r.telecallerId);
                setSearch("");
              }}
              rowClassName={() => "cursor-pointer hover:bg-card-2/60"}
              emptyMessage="No telecallers found."
            />
          ) : viewMode === "calls" ? (
            <DataTable
              columns={callColumns}
              data={calls}
              rowKey={(r) => r.id}
              loading={callsLoading}
              emptyMessage="No records found."
              onLoadMore={loadMoreCalls}
              loadingMore={callsLoadingMore}
              hasMore={callsHasMore}
            />
          ) : (
            <DataTable
              columns={followUpColumns}
              data={followUps}
              rowKey={(r) => r.id}
              loading={loading}
              emptyMessage="No records found."
            />
          )}
        </div>

        <CallHistoryTimelineModal
          show={!!historyCustomerId}
          customerId={historyCustomerId}
          telecallerId={isSuperAdmin ? selectedTelecallerId : undefined}
          onClose={() => setHistoryCustomerId(null)}
          onLogCallClick={(cust) => {
            navigate("/telecallers/calls/create", {
              state: { prefillCustomerId: cust?.id },
            });
          }}
        />
      </div>
    </div>
  );
};

export default TelecallerWorkspacePage;
