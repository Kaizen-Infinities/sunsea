import React, { useState, useEffect, useCallback } from "react";
import { toast } from "react-toastify";
import { FaHistory } from "react-icons/fa";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import EditButton from "../../../components/ui/EditButton/EditButton";
import IconButton from "../../../components/ui/IconButton/IconButton";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import { usePermission } from "../../../hooks/usePermission";
import { useSocket } from "../../../providers/SocketProvider";
import { telecallerService } from "../../../services/telecallerService";
import { formatDate } from "../../../utils/dateUtils";
import {
  CALL_STATUS_OPTIONS,
  type Telecaller,
  type TelecallerCallLog,
} from "../../../types/telecaller.types";
import LogCallModal from "../components/LogCallModal";
import CallHistoryTimelineModal from "../components/CallHistoryTimelineModal";
import TelecallerTabs from "../components/TelecallerTabs";

export const TelecallerCallHistoryPage: React.FC = () => {
  const { can, isSuperAdmin } = usePermission();
  const canEdit = can("telecaller-calls.edit");
  const { socket } = useSocket();

  const [telecallers, setTelecallers] = useState<Telecaller[]>([]);
  const [selectedTelecallerId, setSelectedTelecallerId] = useState("all");
  const [callStatus, setCallStatus] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [calls, setCalls] = useState<TelecallerCallLog[]>([]);
  const [loading, setLoading] = useState(false);

  const [editingCall, setEditingCall] = useState<TelecallerCallLog | null>(null);
  const [historyCustomerId, setHistoryCustomerId] = useState<string | null>(null);

  useEffect(() => {
    if (isSuperAdmin) {
      telecallerService
        .getAll({ pageSize: 200 })
        .then((res) => setTelecallers(res.data || []))
        .catch(() => {});
    }
  }, [isSuperAdmin]);

  const fetchCalls = useCallback(async () => {
    setLoading(true);
    try {
      const res = await telecallerService.getCalls({
        telecallerId: isSuperAdmin ? selectedTelecallerId : undefined,
        callStatus,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
        page,
        pageSize: 20,
      });
      setCalls(res.data || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotalItems(res.pagination?.total || 0);
    } catch {
      toast.error("Failed to fetch call history");
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedTelecallerId, callStatus, startDate, endDate, search, page]);

  useEffect(() => {
    fetchCalls();
  }, [fetchCalls]);

  useEffect(() => {
    if (!socket) return;
    const reload = () => fetchCalls();
    socket.on("telecaller:callLogged", reload);
    return () => {
      socket.off("telecaller:callLogged", reload);
    };
  }, [socket, fetchCalls]);

  const columns: DataTableColumn<TelecallerCallLog>[] = [
    { header: "#", width: "50px", render: (_r, idx) => (page - 1) * 20 + idx + 1 },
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
    ...(isSuperAdmin
      ? [
          {
            header: "TELECALLER",
            render: (r: TelecallerCallLog) =>
              r.telecaller?.employee?.fullName || r.telecaller?.telecallerCode || "—",
          },
        ]
      : []),
    {
      header: "STATUS",
      render: (r) => <StatusBadge status={r.callStatus.replace(/_/g, " ")} />,
    },
    { header: "PURPOSE", accessor: "callPurpose" },
    { header: "OUTCOME", render: (r) => r.callOutcome || "—" },
    {
      header: "NOTES",
      render: (r) => (
        <span className="line-clamp-2 max-w-xs text-xs text-ink-subtle">{r.callNotes || "—"}</span>
      ),
    },
    {
      header: "ACTIONS",
      align: "right",
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          <IconButton
            icon={FaHistory}
            title="Customer Timeline"
            onClick={() => setHistoryCustomerId(r.customerId)}
          />
          {canEdit && <EditButton onClick={() => setEditingCall(r)} />}
        </div>
      ),
    },
  ];

  return (
    <div>
      <TelecallerTabs />
      <div className="w-full px-4 pb-5 sm:px-5">
        <div className="w-full bg-card rounded-b-2xl shadow-sm border-x border-b border-line overflow-hidden">
          <div className="shrink-0 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-3 px-5 py-3.5 border-b border-line">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-ink">Call History & Audit Log</h2>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-card-2 text-ink-subtle border border-line-soft">
                {totalItems}
              </span>
            </div>

            <div className="flex flex-wrap items-end gap-2.5">
              <div className="w-56">
                <SearchInput
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search customer, purpose, notes..."
                />
              </div>
              {isSuperAdmin && (
                <div className="w-48">
                  <SelectInput
                    name="telecallerId"
                    value={selectedTelecallerId}
                    noMargin
                    onChange={(e) => {
                      setSelectedTelecallerId(e.target.value);
                      setPage(1);
                    }}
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
              <div className="w-44">
                <SelectInput
                  name="callStatus"
                  value={callStatus}
                  noMargin
                  onChange={(e) => {
                    setCallStatus(e.target.value);
                    setPage(1);
                  }}
                  options={[{ value: "all", label: "All Statuses" }, ...CALL_STATUS_OPTIONS]}
                />
              </div>
              <div className="w-36">
                <DatePickerCalendar
                  name="startDate"
                  value={startDate}
                  placeholder="From Date"
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="w-36">
                <DatePickerCalendar
                  name="endDate"
                  value={endDate}
                  placeholder="To Date"
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          </div>

          <DataTable
            columns={columns}
            data={calls}
            rowKey={(r) => r.id}
            loading={loading}
            emptyMessage="No call logs found for the selected filters."
            pagination={{
              currentPage: page,
              totalPages,
              totalItems,
              pageSize: 20,
              onPageChange: setPage,
            }}
          />
        </div>

        <LogCallModal
          show={!!editingCall}
          customer={editingCall?.customer || null}
          editingCall={editingCall}
          onClose={() => setEditingCall(null)}
          onSuccess={fetchCalls}
        />

        <CallHistoryTimelineModal
          show={!!historyCustomerId}
          customerId={historyCustomerId}
          telecallerId={isSuperAdmin ? selectedTelecallerId : undefined}
          onClose={() => setHistoryCustomerId(null)}
        />
      </div>
    </div>
  );
};

export default TelecallerCallHistoryPage;
