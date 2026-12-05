import React, { useState, useEffect, useCallback } from "react";
import { toast } from "react-toastify";
import {
  FaUsers,
  FaPhoneAlt,
  FaPhoneVolume,
  FaPhoneSlash,
  FaCalendarAlt,
  FaCheckCircle,
  FaClock,
  FaExclamationTriangle,
  FaChartBar,
} from "react-icons/fa";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import CommonLoader from "../../../components/ui/Loader/CommonLoader";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import { usePermission } from "../../../hooks/usePermission";
import { useSocket } from "../../../providers/SocketProvider";
import { telecallerService } from "../../../services/telecallerService";
import type { Telecaller, TelecallerDashboardResponse } from "../../../types/telecaller.types";
import TelecallerTabs from "../components/TelecallerTabs";

export const TelecallerDashboardPage: React.FC = () => {
  const { isSuperAdmin } = usePermission();
  const { socket } = useSocket();

  const [telecallers, setTelecallers] = useState<Telecaller[]>([]);
  const [selectedTelecallerId, setSelectedTelecallerId] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<TelecallerDashboardResponse | null>(null);

  useEffect(() => {
    if (isSuperAdmin) {
      telecallerService
        .getAll({ pageSize: 200 })
        .then((res) => setTelecallers(res.data || []))
        .catch(() => {});
    }
  }, [isSuperAdmin]);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await telecallerService.getDashboard({
        telecallerId: isSuperAdmin ? selectedTelecallerId : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setData(res);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load telecaller dashboard");
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedTelecallerId, startDate, endDate]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    if (!socket) return;
    const reload = () => fetchDashboard();
    socket.on("telecaller:callLogged", reload);
    socket.on("telecaller:followUpUpdated", reload);
    return () => {
      socket.off("telecaller:callLogged", reload);
      socket.off("telecaller:followUpUpdated", reload);
    };
  }, [socket, fetchDashboard]);

  const m = data?.metrics;
  const kpiCards = [
    { label: "Total Customers", value: m?.totalCustomers ?? 0, sub: "Total assigned customers", icon: <FaUsers className="text-blue-500" /> },
    { label: "Total Calls", value: m?.totalCalls ?? 0, sub: "Number of calls made", icon: <FaPhoneAlt className="text-indigo-500" /> },
    { label: "Answered Calls", value: m?.answeredCalls ?? 0, sub: "Successfully connected calls", icon: <FaPhoneVolume className="text-emerald-500" /> },
    { label: "Unanswered Calls", value: m?.unansweredCalls ?? 0, sub: "Calls not answered", icon: <FaPhoneSlash className="text-amber-500" /> },
    { label: "Follow-ups", value: m?.followUps ?? 0, sub: "Scheduled callback requests", icon: <FaCalendarAlt className="text-sky-500" /> },
    { label: "Completed Follow-ups", value: m?.completedFollowUps ?? 0, sub: "Successfully completed callbacks", icon: <FaCheckCircle className="text-green-500" /> },
    { label: "Pending Follow-ups", value: m?.pendingFollowUps ?? 0, sub: "Calls yet to be completed", icon: <FaClock className="text-orange-500" /> },
    { label: "Overdue Follow-ups", value: m?.overdueFollowUps ?? 0, sub: "Missed scheduled callbacks", icon: <FaExclamationTriangle className="text-red-500" /> },
  ];

  const chartData = (data?.statusBreakdown || []).map((s) => ({
    name: s.status.replace(/_/g, " "),
    count: s.count,
  }));

  const teamColumns: DataTableColumn<TelecallerDashboardResponse["teamPerformance"][0]>[] = [
    { header: "CODE", accessor: "telecallerCode" },
    { header: "TELECALLER", accessor: "telecallerName" },
    { header: "CUSTOMERS", align: "center", accessor: "totalCustomers" },
    { header: "TOTAL CALLS", align: "center", accessor: "totalCalls" },
    { header: "ANSWERED", align: "center", accessor: "answeredCalls" },
    { header: "UNANSWERED", align: "center", accessor: "unansweredCalls" },
    { header: "ANSWER RATE", align: "center", render: (r) => `${r.answerRate}%` },
    { header: "PENDING F/U", align: "center", accessor: "pendingFollowUps" },
    { header: "OVERDUE F/U", align: "center", accessor: "overdueFollowUps" },
    { header: "COMPLETED F/U", align: "center", accessor: "completedFollowUps" },
    { header: "STATUS", render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div>
      <TelecallerTabs />
      <div className="w-full px-4 pb-5 sm:px-5">
        <div className="w-full bg-card rounded-b-2xl shadow-sm border-x border-b border-line overflow-hidden">
          <div className="shrink-0 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 px-5 py-3.5 border-b border-line">
            <div>
              <h2 className="text-base font-bold text-ink">Telecaller Performance Dashboard</h2>
              <p className="text-xs text-ink-subtle">
                Real-time call analytics, follow-up tracking, and team performance
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-2.5">
              {isSuperAdmin && (
                <div className="w-48">
                  <SelectInput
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
              <div className="w-36">
                <DatePickerCalendar
                  name="startDate"
                  value={startDate}
                  placeholder="From Date"
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="w-36">
                <DatePickerCalendar
                  name="endDate"
                  value={endDate}
                  placeholder="To Date"
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="space-y-6 p-5">
            {loading && !data ? (
              <div className="py-16">
                <CommonLoader />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {kpiCards.map((c) => (
                    <div
                      key={c.label}
                      className="rounded-xl border border-line bg-card-2 p-4 shadow-2xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                          {c.label}
                        </span>
                        <span className="text-lg">{c.icon}</span>
                      </div>
                      <div className="mt-2 text-2xl font-bold text-ink">{c.value}</div>
                      <div className="mt-1 text-xs text-ink-subtle">{c.sub}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-line bg-card-2 p-4">
                  <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-ink-subtle">
                    Call Status Distribution
                  </h3>
                  {chartData.length === 0 ? (
                    <div className="py-12 text-center text-sm text-ink-subtle">
                      No call data available for the selected range.
                    </div>
                  ) : (
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                          <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                          <YAxis allowDecimals={false} />
                          <Tooltip />
                          <Bar dataKey="count" fill="#10b981" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                {isSuperAdmin && selectedTelecallerId === "all" && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-ink-subtle">
                      Individual Telecaller Performance
                    </h3>
                    <div className="overflow-hidden rounded-xl border border-line">
                      <DataTable
                        columns={teamColumns}
                        data={data?.teamPerformance || []}
                        rowKey={(r) => r.telecallerId}
                        emptyMessage="No telecallers found."
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TelecallerDashboardPage;
