import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  FaClock,
  FaExclamationTriangle,
  FaMapMarkerAlt,
  FaPhoneAlt,
  FaClipboardList,
  FaCheck,
} from "react-icons/fa";
import { toast } from "react-toastify";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import IconButton from "../../../components/ui/IconButton/IconButton";
import CommonLoader from "../../../components/ui/Loader/CommonLoader";
import { useSocket } from "../../../providers/SocketProvider";
import { salesRepService } from "../../../services/salesRepService";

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

function getYesterdayString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const DashboardDailyReminders: React.FC = () => {
  const navigate = useNavigate();
  const [reminders, setReminders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"today" | "overdue" | "upcoming" | "all">("today");

  // Summary counts across all reminders
  const [kpiCounts, setKpiCounts] = useState({
    today: 0,
    overdue: 0,
    upcoming: 0,
    total: 0,
  });

  const todayStr = useMemo(() => getTodayString(), []);

  // Fetch KPI counts across all records on mount / refresh
  const loadKpiCounts = useCallback(async () => {
    try {
      const allData = await salesRepService.fetchReminders(undefined, {});
      const list = allData || [];
      let todayCount = 0;
      let overdueCount = 0;
      let upcomingCount = 0;

      list.forEach((r: any) => {
        const pDate = r.promisedDate ? r.promisedDate.split("T")[0] : "";
        if (!pDate) return;
        if (pDate === todayStr) {
          todayCount += 1;
        } else if (pDate < todayStr) {
          overdueCount += 1;
        } else {
          upcomingCount += 1;
        }
      });

      setKpiCounts({
        today: todayCount,
        overdue: overdueCount,
        upcoming: upcomingCount,
        total: list.length,
      });
    } catch {
      // ignore
    }
  }, [todayStr]);

  // Load reminders from backend with direct date filter params
  const loadRemindersForActiveTab = useCallback(async () => {
    setLoading(true);
    try {
      let startDate: string | undefined = undefined;
      let endDate: string | undefined = undefined;

      if (activeTab === "today") {
        startDate = todayStr;
        endDate = todayStr;
      } else if (activeTab === "overdue") {
        endDate = getYesterdayString();
      } else if (activeTab === "upcoming") {
        startDate = todayStr;
        endDate = getNextWeekString();
      }

      const data = await salesRepService.fetchReminders(undefined, {
        startDate,
        endDate,
      });
      setReminders(data || []);
    } catch {
      setReminders([]);
    } finally {
      setLoading(false);
    }
  }, [activeTab, todayStr]);

  const { socket } = useSocket();

  useEffect(() => {
    loadKpiCounts();
  }, [loadKpiCounts]);

  useEffect(() => {
    loadRemindersForActiveTab();
  }, [loadRemindersForActiveTab]);

  // Real-time socket sync
  useEffect(() => {
    if (!socket) return;

    const handleReminderRefresh = () => {
      loadKpiCounts();
      loadRemindersForActiveTab();
    };

    socket.on("salesRep:reminderCreated", handleReminderRefresh);
    socket.on("salesRep:reminderResolved", handleReminderRefresh);
    socket.on("salesRep:reminderUpdated", handleReminderRefresh);
    socket.on("salesRep:dailyEntryUpdated", handleReminderRefresh);

    return () => {
      socket.off("salesRep:reminderCreated", handleReminderRefresh);
      socket.off("salesRep:reminderResolved", handleReminderRefresh);
      socket.off("salesRep:reminderUpdated", handleReminderRefresh);
      socket.off("salesRep:dailyEntryUpdated", handleReminderRefresh);
    };
  }, [socket, loadKpiCounts, loadRemindersForActiveTab]);

  const handleRefreshAll = () => {
    loadKpiCounts();
    loadRemindersForActiveTab();
  };

  const getRelativeBadge = (dateStr: string) => {
    if (!dateStr) return null;
    const cleanDate = dateStr.split("T")[0];
    if (cleanDate === todayStr) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
          <FaClock className="w-2.5 h-2.5" /> Due Today
        </span>
      );
    }
    if (cleanDate > todayStr) {
      const diffTime = new Date(cleanDate).getTime() - new Date(todayStr).getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-400 border border-sky-500/30">
          In {diffDays} {diffDays === 1 ? "day" : "days"}
        </span>
      );
    }
    const diffTime = new Date(todayStr).getTime() - new Date(cleanDate).getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
        <FaExclamationTriangle className="w-2.5 h-2.5" /> Overdue by {diffDays}d
      </span>
    );
  };

  const handleResolve = async (entryId: string) => {
    try {
      await salesRepService.resolveReminder(entryId);
      toast.success("Reminder marked as resolved / completed");
      loadKpiCounts();
      loadRemindersForActiveTab();
    } catch {
      toast.error("Failed to mark reminder as resolved");
    }
  };

  // Reusable DataTable Columns
  const columns: DataTableColumn<any>[] = useMemo(
    () => [
      {
        header: "#",
        width: "50px",
        align: "center",
        render: (_row, idx) => (
          <span className="text-ink-subtle font-mono font-medium text-xs">{idx + 1}</span>
        ),
      },
      {
        header: "PROMISED DATE",
        width: "minmax(140px, 1fr)",
        render: (row) => (
          <div className="flex flex-col gap-0.5">
            <span className="font-mono font-bold text-ink text-xs">{row.promisedDate || "—"}</span>
            <div>{getRelativeBadge(row.promisedDate)}</div>
          </div>
        ),
      },
      {
        header: "SALES REP",
        width: "minmax(150px, 1.1fr)",
        render: (row) => {
          const rep = row.salesRep;
          if (!rep) return <span className="text-ink-subtle text-xs">—</span>;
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
            <IconButton
              icon={FaCheck}
              variant="success"
              title="Mark as Resolved / Completed"
              onClick={() => handleResolve(row.id)}
            />
            <IconButton
              icon={FaClipboardList}
              variant="info"
              title="Open Daily Route & Collection Sheet"
              onClick={() => {
                const targetRep = row.salesRepId;
                const targetDate = row.entryDate;
                if (targetRep) {
                  navigate(`/sales-reps/${targetRep}/daily-log?date=${targetDate}`);
                } else {
                  navigate(`/sales-reps/daily-log?date=${targetDate}`);
                }
              }}
            />
          </div>
        ),
      },
    ],
    [navigate, todayStr]
  );

  return (
    <div className="w-full">
      <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden flex flex-col min-h-[280px]">
        {/* ── Widget Header ── */}
        <div className="shrink-0 flex flex-col md:flex-row justify-between items-start md:items-center gap-3.5 px-5 py-3.5 border-b border-line">
          <div>
            <h2 className="text-base font-bold text-ink">Reminders & Follow-ups</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Customer payment follow-ups and route visit promises
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            {/* Quick Filter Tabs (Backend Integrated) */}
            <div className="flex flex-wrap items-center gap-1 bg-card-2/50 p-1 rounded-lg border border-line">
              {[
                { id: "today", label: "Due Today", count: kpiCounts.today, activeColor: "bg-amber-600 text-white" },
                { id: "overdue", label: "Overdue", count: kpiCounts.overdue, activeColor: "bg-rose-600 text-white" },
                { id: "upcoming", label: "Next 7 Days", count: kpiCounts.upcoming, activeColor: "bg-sky-600 text-white" },
                { id: "all", label: "All", count: kpiCounts.total, activeColor: "bg-primary text-white" },
              ].map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? `${tab.activeColor} shadow-xs font-bold`
                        : "text-ink-muted hover:text-ink hover:bg-card"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full ${
                        isActive ? "bg-white/25 text-white" : "bg-card text-ink-subtle"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => navigate("/sales-reps/reminders")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-white hover:bg-primary/90 transition-all cursor-pointer shadow-xs"
            >
              <span>View All</span>
            </button>
          </div>
        </div>

        {/* ── Table View (Fixed Proportional Height Reusable DataTable Component) ── */}
        <div className="flex-1 min-h-[200px] p-0 outline-none flex flex-col justify-center">
          {loading ? (
            <div className="py-12 flex items-center justify-center">
              <CommonLoader text="Loading follow-up reminders..." fullScreen={false} />
            </div>
          ) : (
            <DataTable
              data={reminders}
              rowKey={(r) => r.id}
              loading={loading}
              minHeightClassName="min-h-[190px]"
              maxHeightClassName="max-h-[320px]"
              density="compact"
              className="border-none rounded-none"
              emptyMessage={
                <div className="py-10 flex flex-col items-center justify-center text-center">
                  <FaClock className="w-5 h-5 text-ink-subtle opacity-40 mb-1.5" />
                  <span className="text-xs font-semibold text-ink">
                    {activeTab === "today"
                      ? "No follow-up reminders due for today."
                      : activeTab === "overdue"
                      ? "No overdue reminders."
                      : activeTab === "upcoming"
                      ? "No upcoming reminders in next 7 days."
                      : "No promised reminders or follow-ups found."}
                  </span>
                  <span className="text-[11px] text-ink-subtle mt-0.5">
                    Follow-ups logged from Daily Route sheets will appear here
                  </span>
                </div>
              }
              columns={columns}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardDailyReminders;
