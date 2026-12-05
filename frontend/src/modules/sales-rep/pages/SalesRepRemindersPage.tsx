import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useSearchParams, useParams } from "react-router-dom";
import {
  FaClock,
  FaExclamationTriangle,
  FaPhoneAlt,
  FaMapMarkerAlt,
  FaClipboardList,
  FaCheck,
  FaPlus,
} from "react-icons/fa";
import { toast } from "react-toastify";
import CustomButton from "../../../components/ui/Button/Button";
import BackButton from "../../../components/ui/BackButton/BackButton";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import IconButton from "../../../components/ui/IconButton/IconButton";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import CommonConfirmModal from "../../../components/ui/CommonConfirmModal/CommonConfirmModal";
import { usePermission } from "../../../hooks/usePermission";
import { useSocket } from "../../../providers/SocketProvider";
import { salesRepService } from "../../../services/salesRepService";
import { formatDateDMY } from "../../../utils/dateUtils";
import type { SalesRep } from "../../../types/salesRep.types";
import CreateReminderModal from "../components/CreateReminderModal";

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getNextWeekString(): string {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getStartOfMonthString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

function getEndOfMonthString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
}

const VISIBLE_PAGE_SIZE = 12;

export const SalesRepRemindersPage: React.FC = () => {
  const navigate = useNavigate();
  const { id: paramRepId } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const { can } = usePermission();
  const canCreate =
    can("sales-rep-reminders.create");
  const canEdit =
    can("sales-rep-reminders.edit");
  const canViewDailyLog =
    can("sales-rep-daily-log.view");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedReminderForResolve, setSelectedReminderForResolve] = useState<any | null>(null);
  const [isResolving, setIsResolving] = useState(false);

  // Visible count for infinite scroll (local pagination)
  const [visibleCount, setVisibleCount] = useState(VISIBLE_PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);

  // Filters
  const [selectedRepId, setSelectedRepId] = useState<string>(
    paramRepId || searchParams.get("repId") || "all"
  );
  const [startDate, setStartDate] = useState<string>(searchParams.get("startDate") || "");
  const [endDate, setEndDate] = useState<string>(searchParams.get("endDate") || "");
  const [searchTerm, setSearchTerm] = useState<string>(searchParams.get("search") || "");
  const [dateFilterPreset, setDateFilterPreset] = useState<"all" | "today" | "upcoming" | "month" | "overdue">("all");

  // Data
  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);
  const [reminders, setReminders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingReps, setLoadingReps] = useState(false);

  const { socket } = useSocket();

  // Load Sales Reps
  const loadSalesReps = useCallback(async () => {
    setLoadingReps(true);
    try {
      const res = await salesRepService.fetchAll({ pageSize: 100, status: "Active" });
      setSalesReps(res.data || []);
    } catch {
      // ignore
    } finally {
      setLoadingReps(false);
    }
  }, []);

  useEffect(() => {
    loadSalesReps();
  }, [loadSalesReps]);

  // Rep Options for Filter
  const repOptions = useMemo(() => {
    const list = salesReps.map((r) => ({
      value: r.id,
      label: `${r.employee?.fullName || "—"} (${r.repCode})`,
    }));
    return [{ value: "all", label: "All Sales Representatives" }, ...list];
  }, [salesReps]);

  // Load Reminders
  const loadReminders = useCallback(async () => {
    setLoading(true);
    setVisibleCount(VISIBLE_PAGE_SIZE);
    try {
      const data = await salesRepService.fetchReminders(
        selectedRepId === "all" ? undefined : selectedRepId,
        {
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          search: searchTerm || undefined,
        }
      );
      setReminders(data || []);
    } catch {
      setReminders([]);
    } finally {
      setLoading(false);
    }
  }, [selectedRepId, startDate, endDate, searchTerm]);

  useEffect(() => {
    loadReminders();
  }, [loadReminders]);

  // Real-time socket sync
  useEffect(() => {
    if (!socket) return;

    const handleReminderRefresh = () => {
      loadReminders();
    };

    const handleRepRefresh = () => {
      loadSalesReps();
    };

    socket.on("salesRep:reminderCreated", handleReminderRefresh);
    socket.on("salesRep:reminderResolved", handleReminderRefresh);
    socket.on("salesRep:reminderUpdated", handleReminderRefresh);
    socket.on("salesRep:dailyEntryUpdated", handleReminderRefresh);
    socket.on("salesRep:created", handleRepRefresh);
    socket.on("salesRep:updated", handleRepRefresh);
    socket.on("salesRep:deleted", handleRepRefresh);

    return () => {
      socket.off("salesRep:reminderCreated", handleReminderRefresh);
      socket.off("salesRep:reminderResolved", handleReminderRefresh);
      socket.off("salesRep:reminderUpdated", handleReminderRefresh);
      socket.off("salesRep:dailyEntryUpdated", handleReminderRefresh);
      socket.off("salesRep:created", handleRepRefresh);
      socket.off("salesRep:updated", handleRepRefresh);
      socket.off("salesRep:deleted", handleRepRefresh);
    };
  }, [socket, loadReminders, loadSalesReps]);

  // Quick Date Preset handler
  const handlePresetChange = (preset: "all" | "today" | "upcoming" | "month" | "overdue") => {
    setDateFilterPreset(preset);
    const today = getTodayString();

    if (preset === "all") {
      setStartDate("");
      setEndDate("");
    } else if (preset === "today") {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === "upcoming") {
      setStartDate(today);
      setEndDate(getNextWeekString());
    } else if (preset === "month") {
      setStartDate(getStartOfMonthString());
      setEndDate(getEndOfMonthString());
    } else if (preset === "overdue") {
      setStartDate("");
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;
      setEndDate(yStr);
    }
  };

  // KPI Calculations
  const todayStr = getTodayString();
  const kpiStats = useMemo(() => {
    let dueToday = 0;
    let upcoming = 0;
    let overdue = 0;

    reminders.forEach((r) => {
      const pDate = r.promisedDate ? r.promisedDate.split("T")[0] : "";
      if (!pDate) return;
      if (pDate === todayStr) {
        dueToday += 1;
      } else if (pDate > todayStr) {
        upcoming += 1;
      } else {
        overdue += 1;
      }
    });

    return {
      total: reminders.length,
      dueToday,
      upcoming,
      overdue,
    };
  }, [reminders, todayStr]);

  // Format Relative Badge
  const getRelativeDateBadge = (dateStr: string) => {
    if (!dateStr) return null;
    const cleanDate = dateStr.split("T")[0];
    if (cleanDate === todayStr) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30">
          <FaClock className="w-2.5 h-2.5" /> Due Today
        </span>
      );
    }
    if (cleanDate > todayStr) {
      const diffTime = new Date(cleanDate).getTime() - new Date(todayStr).getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-500/30">
          In {diffDays} {diffDays === 1 ? "day" : "days"}
        </span>
      );
    }
    // Overdue
    const diffTime = new Date(todayStr).getTime() - new Date(cleanDate).getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/30">
        <FaExclamationTriangle className="w-2.5 h-2.5" /> Overdue by {diffDays}d
      </span>
    );
  };

  const handleResolveReminder = async (entryId: string) => {
    try {
      await salesRepService.resolveReminder(entryId, selectedRepId !== "all" ? selectedRepId : undefined);
      toast.success("Reminder marked as resolved / completed");
      await loadReminders();
    } catch {
      toast.error("Failed to mark reminder as resolved");
    }
  };

  // Infinite scroll state derived from full reminders array
  const visibleReminders = reminders.slice(0, visibleCount);
  const hasMore = visibleCount < reminders.length;

  const loadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setTimeout(() => {
      setVisibleCount((prev) => Math.min(prev + VISIBLE_PAGE_SIZE, reminders.length));
      setLoadingMore(false);
    }, 0);
  }, [loadingMore, hasMore, reminders.length]);

  // DataTable Column Definitions
  const columns: DataTableColumn<any>[] = useMemo(
    () => [
      {
        header: "#",
        width: "50px",
        align: "center",
        render: (_row, idx) => (
          <span className="text-ink-subtle font-mono font-medium text-xs">
            {idx + 1}
          </span>
        ),
      },
      {
        header: "PROMISED DATE",
        width: "minmax(140px, 1fr)",
        render: (row) => (
          <div className="flex flex-col gap-0.5">
            <span className="font-mono font-bold text-ink text-xs">
              {row.promisedDate ? formatDateDMY(row.promisedDate) : "—"}
            </span>
            <div>{getRelativeDateBadge(row.promisedDate)}</div>
          </div>
        ),
      },
      {
        header: "SALES REP",
        width: "minmax(150px, 1.1fr)",
        render: (row) => {
          const rep = row.salesRep;
          if (!rep) return <span className="text-ink-subtle text-xs italic font-medium">Unassigned</span>;
          return (
            <div className="flex flex-col">
              <span className="font-semibold text-ink text-xs">{rep.fullName || "—"}</span>
              <span className="text-[11px] text-ink-muted font-mono">
                {rep.repCode} {rep.mobile ? `• ${rep.mobile}` : ""}
              </span>
            </div>
          );
        },
      },
      {
        header: "CUSTOMER",
        width: "minmax(200px, 1.6fr)",
        render: (row) => {
          const cust = row.customer;
          return (
            <div className="flex flex-col">
              <span className="font-bold text-ink text-xs">
                {cust?.firmName || cust?.displayName || "—"}
              </span>
              <div className="flex items-center gap-2 text-[11px] text-ink-muted mt-0.5">
                <span className="font-mono text-ink-subtle">({cust?.customerCode})</span>
                {cust?.city && (
                  <span className="inline-flex items-center gap-0.5">
                    <FaMapMarkerAlt className="w-2.5 h-2.5 opacity-60" />
                    {cust.city}
                  </span>
                )}
                {cust?.mobile && (
                  <span className="inline-flex items-center gap-0.5">
                    <FaPhoneAlt className="w-2.5 h-2.5 opacity-60" />
                    {cust.mobile}
                  </span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        header: "OUTSTANDING",
        width: "minmax(130px, 0.9fr)",
        align: "right",
        render: (row) => {
          const bal = Number(row.customer?.outstandingAmount || 0);
          return (
            <span
              className={`font-mono text-xs font-bold ${
                bal > 0 ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"
              }`}
            >
              ₹{bal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </span>
          );
        },
      },
      {
        header: "REMARKS & NOTES",
        width: "minmax(220px, 2fr)",
        render: (row) => (
          <p className="text-ink text-xs leading-relaxed font-sans line-clamp-2" title={row.remarks || ""}>
            {row.remarks || <span className="text-ink-subtle italic">No remarks recorded</span>}
          </p>
        ),
      },
      {
        header: "ACTIONS",
        width: "minmax(110px, 0.8fr)",
        align: "center",
        render: (row) => (
          <div className="flex items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            {canEdit && (
              <IconButton
                icon={FaCheck}
                variant="success"
                title="Mark as Resolved / Completed"
                onClick={() => setSelectedReminderForResolve(row)}
              />
            )}
            {canViewDailyLog && (
              <IconButton
                icon={FaClipboardList}
                variant="info"
                title="Open Daily Route & Collection Sheet"
                onClick={() => {
                  const targetRep = row.salesRepId || selectedRepId;
                  const targetDate = row.entryDate;
                  if (targetRep && targetRep !== "all") {
                    navigate(`/sales-reps/${targetRep}/daily-log?date=${targetDate}`);
                  } else {
                    navigate(`/sales-reps/daily-log?date=${targetDate}`);
                  }
                }}
              />
            )}
          </div>
        ),
      },
    ],
    [selectedRepId, navigate, todayStr, canEdit, canViewDailyLog]
  );

  // Global F2 / Insert shortcut to open Create Reminder Modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2" || e.key === "Insert") {
        e.preventDefault();
        e.stopPropagation();
        if (canCreate) {
          setShowCreateModal(true);
        }
      }
    };
    const handleSaveOrNew = () => {
      if (canCreate && !showCreateModal) {
        setShowCreateModal(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("fkey-new", handleSaveOrNew);
    window.addEventListener("fkey-save", handleSaveOrNew);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("fkey-new", handleSaveOrNew);
      window.removeEventListener("fkey-save", handleSaveOrNew);
    };
  }, [canCreate, showCreateModal]);

  return (
    <div className="w-full p-4 sm:p-5">
      <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden">
        {/* ── 1. Page Header (Standard Master Header) ── */}
        <div className="shrink-0 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 px-5 py-3.5 border-b border-line">
          <div>
            <h2 className="text-base font-bold text-ink">Reminders & Follow-ups</h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <SearchInput
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
              }}
              placeholder="Search reminders..."
            />

            {/* Quick Rep Switcher in Header */}
            <div className="w-60">
              <SelectInput
                name="selectedRepId"
                value={selectedRepId}
                onChange={(e) => {
                  setSelectedRepId(e.target.value);
                }}
                options={repOptions}
                noMargin
                disabled={loadingReps}
              />
            </div>

            {canCreate && (
              <CustomButton
                text="Create Reminder"
                icon={FaPlus}
                onClick={() => setShowCreateModal(true)}
              />
            )}
          </div>
        </div>

        {/* ── 2. Filter Toolbar Ribbon: KPI Tabs & Date Range ── */}
        <div className="shrink-0 px-5 py-3 border-b border-line bg-card-2/20 flex flex-wrap items-center justify-between gap-3">
          {/* Quick Preset Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              {
                id: "all",
                label: "All Reminders",
                count: kpiStats.total,
                activeColor: "bg-primary text-white",
              },
              {
                id: "today",
                label: "Due Today",
                count: kpiStats.dueToday,
                activeColor: "bg-amber-600 text-white",
              },
              {
                id: "upcoming",
                label: "Next 7 Days",
                count: kpiStats.upcoming,
                activeColor: "bg-sky-600 text-white",
              },
              {
                id: "month",
                label: "This Month",
                count: null,
                activeColor: "bg-primary text-white",
              },
              {
                id: "overdue",
                label: "Overdue",
                count: kpiStats.overdue,
                activeColor: "bg-rose-600 text-white",
              },
            ].map((tab) => {
              const isActive = dateFilterPreset === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handlePresetChange(tab.id as any)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                    isActive
                      ? `${tab.activeColor} border-transparent shadow-xs font-bold`
                      : "bg-card text-ink-muted hover:text-ink hover:bg-card-2 border-line"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== null && (
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold ${
                        isActive ? "bg-white/25 text-white" : "bg-card-2 text-ink-muted"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Date Range Picker */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-muted font-medium">From:</span>
            <div className="w-34">
              <DatePickerCalendar
                name="startDate"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setDateFilterPreset("all");
                }}
                placeholder="dd-mm-yyyy"
              />
            </div>

            <span className="text-xs text-ink-muted font-medium">To:</span>
            <div className="w-34">
              <DatePickerCalendar
                name="endDate"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setDateFilterPreset("all");
                }}
                placeholder="dd-mm-yyyy"
              />
            </div>

            {(startDate || endDate || searchTerm || selectedRepId !== "all" || dateFilterPreset !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setStartDate("");
                  setEndDate("");
                  setSearchTerm("");
                  setSelectedRepId("all");
                  setDateFilterPreset("all");
                }}
                className="text-xs text-ink-muted hover:text-primary underline transition-colors cursor-pointer font-medium ml-1"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* ── 3. Table View (Common DataTable Component) ── */}
        <div className="p-0 outline-none">
          <DataTable
            className="border-0 rounded-none shadow-none"
            data={visibleReminders}
            rowKey={(r) => r.id}
            loading={loading}
            emptyMessage="No promised reminders or follow-ups found."
            columns={columns}
            onLoadMore={loadMore}
            loadingMore={loadingMore}
            hasMore={hasMore}
          />
        </div>
      </div>

      {/* Manual Follow-up Reminder Creation Modal */}
      <CreateReminderModal
        show={showCreateModal}
        salesReps={salesReps}
        initialRepId={selectedRepId !== "all" ? selectedRepId : undefined}
        onClose={() => setShowCreateModal(false)}
        onSuccess={() => {
          loadReminders();
        }}
      />

      {/* Complete / Resolve Reminder Confirmation Modal */}
      <CommonConfirmModal
        isOpen={selectedReminderForResolve !== null}
        onClose={() => setSelectedReminderForResolve(null)}
        onCancel={() => setSelectedReminderForResolve(null)}
        onConfirm={async () => {
          if (!selectedReminderForResolve) return;
          setIsResolving(true);
          try {
            await salesRepService.resolveReminder(
              selectedReminderForResolve.id,
              selectedRepId !== "all" ? selectedRepId : undefined
            );
            toast.success("Reminder marked as resolved / completed");
            setSelectedReminderForResolve(null);
            await loadReminders();
          } catch {
            toast.error("Failed to mark reminder as resolved");
          } finally {
            setIsResolving(false);
          }
        }}
        title="Complete Follow-up Reminder"
        message={
          selectedReminderForResolve
            ? `Are you sure you want to mark the follow-up reminder for "${
                selectedReminderForResolve.customer?.firmName ||
                selectedReminderForResolve.customer?.displayName ||
                "this customer"
              }" scheduled on ${selectedReminderForResolve.promisedDate} as completed / resolved?`
            : "Are you sure you want to mark this reminder as completed?"
        }
        confirmText={isResolving ? "Completing..." : "Mark as Completed"}
        cancelText="Cancel"
        confirmVariant="success"
        isDangerous={false}
      />
    </div>
  );
};

export default SalesRepRemindersPage;
