import React, { useState, useEffect, useCallback } from "react";
import { toast } from "react-toastify";
import { FaClock, FaCheck, FaPhoneAlt, FaExclamationTriangle } from "react-icons/fa";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import CustomButton from "../../../components/ui/Button/Button";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import { usePermission } from "../../../hooks/usePermission";
import { useSocket } from "../../../providers/SocketProvider";
import { telecallerService } from "../../../services/telecallerService";
import { formatDate } from "../../../utils/dateUtils";
import type { Telecaller, TelecallerFollowUp } from "../../../types/telecaller.types";
import LogCallModal from "../components/LogCallModal";
import TelecallerTabs from "../components/TelecallerTabs";

export const TelecallerFollowUpsPage: React.FC = () => {
  const { can, isSuperAdmin } = usePermission();
  const canEdit = can("telecaller-followups.edit");
  const { socket } = useSocket();

  const [tab, setTab] = useState<"pending" | "overdue" | "completed" | "all">("pending");
  const [telecallers, setTelecallers] = useState<Telecaller[]>([]);
  const [selectedTelecallerId, setSelectedTelecallerId] = useState("all");
  const [search, setSearch] = useState("");
  const [followUps, setFollowUps] = useState<TelecallerFollowUp[]>([]);
  const [loading, setLoading] = useState(false);

  const [callbackTarget, setCallbackTarget] = useState<TelecallerFollowUp | null>(null);

  useEffect(() => {
    if (isSuperAdmin) {
      telecallerService
        .getAll({ pageSize: 200 })
        .then((res) => setTelecallers(res.data || []))
        .catch(() => {});
    }
  }, [isSuperAdmin]);

  const fetchFollowUps = useCallback(async () => {
    setLoading(true);
    try {
      const data = await telecallerService.getFollowUps({
        telecallerId: isSuperAdmin ? selectedTelecallerId : undefined,
        tab,
        search: search || undefined,
      });
      setFollowUps(data);
    } catch {
      toast.error("Failed to fetch follow-ups");
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, selectedTelecallerId, tab, search]);

  useEffect(() => {
    fetchFollowUps();
  }, [fetchFollowUps]);

  useEffect(() => {
    if (!socket) return;
    const reload = () => fetchFollowUps();
    socket.on("telecaller:followUpUpdated", reload);
    return () => {
      socket.off("telecaller:followUpUpdated", reload);
    };
  }, [socket, fetchFollowUps]);

  const handleQuickComplete = async (fu: TelecallerFollowUp) => {
    try {
      await telecallerService.completeFollowUp(fu.id);
      toast.success("Follow-up marked as completed");
      fetchFollowUps();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to complete follow-up");
    }
  };

  const columns: DataTableColumn<TelecallerFollowUp>[] = [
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
        r.status === "PENDING" && canEdit ? (
          <div className="flex items-center justify-end gap-2">
            <CustomButton
              variant="primary"
              size="sm"
              icon={FaPhoneAlt}
              text="Log Callback"
              onClick={() => setCallbackTarget(r)}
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

  return (
    <div>
      <TelecallerTabs />
      <div className="w-full px-4 pb-5 sm:px-5">
        <div className="w-full bg-card rounded-b-2xl shadow-sm border-x border-b border-line overflow-hidden">
          <div className="shrink-0 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 px-5 py-3.5 border-b border-line">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-ink">Follow-up Reminders</h2>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-card-2 text-ink-subtle border border-line-soft">
                  {followUps.length}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(["pending", "overdue", "completed", "all"] as const).map((t) => (
                  <CustomButton
                    key={t}
                    variant={tab === t ? "primary" : "secondary"}
                    size="sm"
                    text={t.charAt(0).toUpperCase() + t.slice(1)}
                    onClick={() => setTab(t)}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-56">
                <SearchInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer or notes..."
                />
              </div>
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
            </div>
          </div>

          <DataTable
            columns={columns}
            data={followUps}
            rowKey={(r) => r.id}
            loading={loading}
            emptyMessage={`No ${tab} follow-ups found.`}
          />
        </div>

        <LogCallModal
          show={!!callbackTarget}
          customer={callbackTarget?.customer || null}
          telecallerId={callbackTarget?.telecallerId}
          followUpIdToResolve={callbackTarget?.id || null}
          onClose={() => setCallbackTarget(null)}
          onSuccess={fetchFollowUps}
        />
      </div>
    </div>
  );
};

export default TelecallerFollowUpsPage;
