import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  FaMoneyCheckAlt,
  FaCheck,
  FaTimes,
  FaEye,
  FaSyncAlt,
  FaClock,
  FaCheckCircle,
  FaTimesCircle,
  FaHandHoldingUsd,
} from "react-icons/fa";
import { toast } from "react-toastify";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import CustomButton from "../../../components/ui/Button/Button";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import TextInput from "../../../components/form/TextInput/TextInput";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import { usePermission } from "../../../hooks/usePermission";
import { useInfiniteList } from "../../../hooks/useInfiniteList";
import { useSocket } from "../../../providers/SocketProvider";
import { salesRepService } from "../../../services/salesRepService";
import { getImageUrl } from "../../../utils/ImageUrls";
import type {
  SalesRep,
  ChequeTransferEntry,
  ChequeTransfersResponse,
  ChequeTransferStatus,
} from "../../../types/salesRep.types";

const STATUS_OPTIONS = [
  { label: "All Statuses", value: "ALL" },
  { label: "Pending", value: "CHEQUE_PENDING" },
  { label: "Handed Over", value: "CHEQUE_HANDED_OVER" },
  { label: "Approved", value: "CHEQUE_APPROVED" },
  { label: "Rejected", value: "CHEQUE_REJECTED" },
];

const STATUS_BADGE_MAP: Record<string, { label: string; className: string }> = {
  CHEQUE_PENDING: {
    label: "Pending",
    className: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  },
  CHEQUE_HANDED_OVER: {
    label: "Handed Over",
    className: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
  },
  CHEQUE_APPROVED: {
    label: "Approved",
    className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  },
  CHEQUE_REJECTED: {
    label: "Rejected",
    className: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
  },
};

export const SalesRepChequeTransfersPage: React.FC = () => {
  const { can } = usePermission();
  const canEdit = can("sales-reps.edit") || can("sales-rep-daily-log.edit");
  const { socket } = useSocket();

  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);
  const [selectedRepId, setSelectedRepId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");

  const [summary, setSummary] = useState<ChequeTransfersResponse["summary"]>({
    totalCount: 0,
    totalAmount: 0,
    pendingCount: 0,
    pendingAmount: 0,
    handedOverCount: 0,
    handedOverAmount: 0,
    approvedCount: 0,
    approvedAmount: 0,
    rejectedCount: 0,
    rejectedAmount: 0,
  });

  // Image preview modal
  const [previewEntry, setPreviewEntry] = useState<ChequeTransferEntry | null>(null);

  // Approve / Reject confirmation modal
  const [actionModal, setActionModal] = useState<{
    show: boolean;
    entry: ChequeTransferEntry | null;
    targetStatus: ChequeTransferStatus;
    remarks: string;
    submitting: boolean;
  }>({
    show: false,
    entry: null,
    targetStatus: "CHEQUE_APPROVED",
    remarks: "",
    submitting: false,
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    salesRepService
      .fetchAll({ pageSize: 100 })
      .then((res) => setSalesReps(res.data || []))
      .catch(() => {});
  }, []);

  const fetcher = useCallback(
    async (page: number, pageSize: number) => {
      const res: any = await salesRepService.fetchChequeTransfers({
        salesRepId: selectedRepId,
        status: statusFilter,
        search: debouncedSearch || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        pageSize,
      });
      if (res?.summary) setSummary(res.summary);
      const list = res?.data || res?.entries || [];
      return {
        data: list,
        total: Number(res?.total ?? list.length),
        page: Number(res?.page ?? page),
        pageSize: Number(res?.pageSize ?? pageSize),
        totalPages: Number(res?.totalPages ?? 1),
      };
    },
    [selectedRepId, statusFilter, debouncedSearch, startDate, endDate]
  );

  const {
    items: entries,
    total,
    loading,
    loadingMore,
    hasMore,
    loadMore,
    refresh: loadCheques,
  } = useInfiniteList<ChequeTransferEntry>({
    fetcher,
    resetKey: `${selectedRepId}:${statusFilter}:${debouncedSearch}:${startDate}:${endDate}`,
    socketModule: "salesRep",
  });

  useEffect(() => {
    if (!socket) return;
    const onUpdate = () => loadCheques();
    socket.on("salesRep:chequeUpdated", onUpdate);
    socket.on("salesRep:dailyEntryUpdated", onUpdate);
    return () => {
      socket.off("salesRep:chequeUpdated", onUpdate);
      socket.off("salesRep:dailyEntryUpdated", onUpdate);
    };
  }, [socket, loadCheques]);

  const repOptions = useMemo(
    () => [
      { label: "All Sales Reps", value: "all" },
      ...salesReps.map((r) => ({
        label: `${r.employee?.fullName || r.repCode} (${r.repCode})`,
        value: r.id,
      })),
    ],
    [salesReps]
  );

  const handleOpenAction = (entry: ChequeTransferEntry, targetStatus: ChequeTransferStatus) => {
    setActionModal({
      show: true,
      entry,
      targetStatus,
      remarks: "",
      submitting: false,
    });
  };

  const handleConfirmAction = async () => {
    if (!actionModal.entry) return;
    setActionModal((prev) => ({ ...prev, submitting: true }));
    try {
      await salesRepService.updateChequeStatus(actionModal.entry.id, {
        status: actionModal.targetStatus,
        remarks: actionModal.remarks.trim() || null,
      });
      toast.success(
        actionModal.targetStatus === "CHEQUE_APPROVED"
          ? "Cheque marked as Approved"
          : "Cheque marked as Rejected"
      );
      setActionModal((prev) => ({ ...prev, show: false, submitting: false }));
      loadCheques();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update cheque status");
      setActionModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const columns: DataTableColumn<ChequeTransferEntry>[] = [
    {
      header: "#",
      width: "55px",
      align: "center",
      render: (_row, idx) => <span className="font-mono text-xs text-ink-subtle">{idx + 1}</span>,
    },
    {
      header: "DATE",
      width: "110px",
      render: (row) => <span className="font-mono text-xs text-ink">{row.entryDate}</span>,
    },
    {
      header: "SALES REP",
      width: "minmax(150px, 1fr)",
      render: (row) => (
        <div>
          <div className="text-xs font-semibold text-ink">{row.salesRepName}</div>
          {row.salesRepCode && (
            <div className="text-[10px] font-mono text-ink-subtle">{row.salesRepCode}</div>
          )}
        </div>
      ),
    },
    {
      header: "CUSTOMER",
      width: "minmax(180px, 1.3fr)",
      render: (row) => (
        <div>
          <div className="text-xs font-semibold text-ink">{row.customerName}</div>
          {row.customerCode && (
            <div className="text-[10px] font-mono text-ink-subtle">{row.customerCode}</div>
          )}
        </div>
      ),
    },
    {
      header: "CHEQUE NO",
      width: "120px",
      render: (row) => (
        <span className="font-mono text-xs text-ink-muted">{row.referenceNo || "—"}</span>
      ),
    },
    {
      header: "AMOUNT (₹)",
      width: "130px",
      align: "right",
      render: (row) => (
        <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
          ₹{Number(row.collectedAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      header: "CHEQUE IMAGE",
      width: "120px",
      align: "center",
      render: (row) =>
        row.chequePhotoUrl ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPreviewEntry(row);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <FaEye className="w-3 h-3" />
            <span>View</span>
          </button>
        ) : (
          <span className="text-xs text-ink-subtle">—</span>
        ),
    },
    {
      header: "STATUS",
      width: "130px",
      align: "center",
      render: (row) => {
        const badge = STATUS_BADGE_MAP[row.status] || STATUS_BADGE_MAP.CHEQUE_PENDING;
        return (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}
          >
            {badge.label}
          </span>
        );
      },
    },
    {
      header: "REMARKS",
      width: "minmax(150px, 1fr)",
      render: (row) => (
        <span className="text-xs text-ink-subtle line-clamp-2" title={row.remarks || ""}>
          {row.remarks || "—"}
        </span>
      ),
    },
    {
      header: "ACTIONS",
      width: "130px",
      align: "center",
      render: (row) => {
        if (!canEdit) return <span className="text-xs text-ink-subtle">—</span>;
        return (
          <div className="flex items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            {row.status !== "CHEQUE_APPROVED" && (
              <button
                type="button"
                title="Approve Cheque"
                onClick={() => handleOpenAction(row, "CHEQUE_APPROVED")}
                className="w-7 h-7 rounded-lg flex items-center justify-center bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30 transition-colors cursor-pointer"
              >
                <FaCheck className="w-3 h-3" />
              </button>
            )}
            {row.status !== "CHEQUE_REJECTED" && (
              <button
                type="button"
                title="Reject Cheque"
                onClick={() => handleOpenAction(row, "CHEQUE_REJECTED")}
                className="w-7 h-7 rounded-lg flex items-center justify-center bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25 border border-rose-500/30 transition-colors cursor-pointer"
              >
                <FaTimes className="w-3 h-3" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="w-full p-4 sm:p-5 space-y-4">
      {/* Top KPI Summary Cards (Click to filter) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            key: "CHEQUE_PENDING",
            label: "Pending Cheques",
            count: summary.pendingCount,
            amount: summary.pendingAmount,
            icon: <FaClock className="text-amber-500" />,
            ring: "border-amber-500/40 bg-amber-500/5",
          },
          {
            key: "CHEQUE_HANDED_OVER",
            label: "Handed Over",
            count: summary.handedOverCount,
            amount: summary.handedOverAmount,
            icon: <FaHandHoldingUsd className="text-sky-500" />,
            ring: "border-sky-500/40 bg-sky-500/5",
          },
          {
            key: "CHEQUE_APPROVED",
            label: "Approved",
            count: summary.approvedCount,
            amount: summary.approvedAmount,
            icon: <FaCheckCircle className="text-emerald-500" />,
            ring: "border-emerald-500/40 bg-emerald-500/5",
          },
          {
            key: "CHEQUE_REJECTED",
            label: "Rejected",
            count: summary.rejectedCount,
            amount: summary.rejectedAmount,
            icon: <FaTimesCircle className="text-rose-500" />,
            ring: "border-rose-500/40 bg-rose-500/5",
          },
        ].map((card) => {
          const active = statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setStatusFilter(active ? "ALL" : card.key)}
              className={`text-left rounded-xl border p-3.5 shadow-2xs transition-all cursor-pointer ${
                active ? card.ring : "border-line bg-card hover:bg-card-2/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  {card.label} ({card.count})
                </span>
                <span className="text-sm">{card.icon}</span>
              </div>
              <div className="mt-1.5 text-lg font-black font-mono text-ink">
                ₹{Number(card.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Card */}
      <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden flex flex-col">
        <div className="shrink-0 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 px-5 py-3.5 border-b border-line">
          <div className="flex items-center gap-2.5">
            <FaMoneyCheckAlt className="text-amber-500 w-4 h-4" />
            <h2 className="text-base font-bold text-ink">Cheque Transfers</h2>
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-card-2 text-ink-subtle border border-line-soft font-mono">
              {total}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
            <div className="w-full sm:w-64 shrink-0">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, rep, chq no..."
              />
            </div>

            <div className="w-full sm:w-52 shrink-0">
              <SelectInput
                name="salesRepFilter"
                value={selectedRepId}
                onChange={(e) => setSelectedRepId(e.target.value)}
                options={repOptions}
                noMargin
              />
            </div>

            <div className="w-full sm:w-44 shrink-0">
              <SelectInput
                name="statusFilter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={STATUS_OPTIONS}
                noMargin
              />
            </div>

            <div className="w-full sm:w-36 shrink-0">
              <DatePickerCalendar
                name="startDate"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                placeholder="From Date"
              />
            </div>

            <div className="w-full sm:w-36 shrink-0">
              <DatePickerCalendar
                name="endDate"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                placeholder="To Date"
              />
            </div>

            <CustomButton
              variant="secondary"
              size="sm"
              icon={FaSyncAlt}
              text="Refresh"
              onClick={loadCheques}
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={entries}
          rowKey={(r) => r.id}
          loading={loading}
          onLoadMore={loadMore}
          loadingMore={loadingMore}
          hasMore={hasMore}
          emptyMessage="No cheque collection entries found."
        />
      </div>

      {/* Cheque Photo Preview Modal */}
      <CommonModal
        show={Boolean(previewEntry)}
        onHide={() => setPreviewEntry(null)}
        title={
          previewEntry
            ? `Cheque Photo — ${previewEntry.customerName}${previewEntry.referenceNo ? ` (Chq #${previewEntry.referenceNo})` : ""}`
            : "Cheque Photo"
        }
        maxWidth="3xl"
        footer={
          <CustomButton
            type="button"
            variant="secondary"
            size="sm"
            text="Close"
            onClick={() => setPreviewEntry(null)}
          />
        }
      >
        {previewEntry?.chequePhotoUrl && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted bg-card-2 rounded-lg px-3 py-2 border border-line-soft">
              <span>
                Sales Rep: <strong className="text-ink">{previewEntry.salesRepName}</strong>
              </span>
              <span>
                Date: <strong className="font-mono text-ink">{previewEntry.entryDate}</strong>
              </span>
              <span>
                Amount:{" "}
                <strong className="font-mono text-amber-600 dark:text-amber-400">
                  ₹{Number(previewEntry.collectedAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </strong>
              </span>
            </div>
            <div className="flex items-center justify-center max-h-[65vh] overflow-auto rounded-xl bg-black/15 p-2">
              <img
                src={getImageUrl(previewEntry.chequePhotoUrl)}
                alt="Cheque Photo"
                className="max-h-[62vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        )}
      </CommonModal>

      {/* Approve / Reject Confirmation Modal */}
      <CommonModal
        show={actionModal.show}
        onHide={() => setActionModal((prev) => ({ ...prev, show: false }))}
        title={
          actionModal.targetStatus === "CHEQUE_APPROVED"
            ? "Approve Cheque"
            : "Reject Cheque"
        }
        maxWidth="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <CustomButton
              type="button"
              variant="secondary"
              size="sm"
              text="Cancel"
              onClick={() => setActionModal((prev) => ({ ...prev, show: false }))}
              disabled={actionModal.submitting}
            />
            <CustomButton
              type="button"
              variant={actionModal.targetStatus === "CHEQUE_APPROVED" ? "primary" : "danger"}
              size="sm"
              text={
                actionModal.submitting
                  ? "Updating..."
                  : actionModal.targetStatus === "CHEQUE_APPROVED"
                    ? "Confirm Approve"
                    : "Confirm Reject"
              }
              onClick={handleConfirmAction}
              disabled={actionModal.submitting}
            />
          </div>
        }
      >
        {actionModal.entry && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-card-2 border border-line-soft p-3 space-y-1">
              <div className="flex justify-between">
                <span className="text-ink-subtle">Customer:</span>
                <strong className="text-ink">{actionModal.entry.customerName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-subtle">Sales Rep:</span>
                <strong className="text-ink">{actionModal.entry.salesRepName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-subtle">Cheque No:</span>
                <strong className="font-mono text-ink">{actionModal.entry.referenceNo || "—"}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-subtle">Amount:</span>
                <strong className="font-mono text-amber-600 dark:text-amber-400">
                  ₹{Number(actionModal.entry.collectedAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </strong>
              </div>
            </div>

            <TextInput
              label={
                actionModal.targetStatus === "CHEQUE_REJECTED"
                  ? "Rejection Reason / Remarks"
                  : "Approval Note / Remarks (Optional)"
              }
              name="chequeActionRemarks"
              value={actionModal.remarks}
              onChange={(e) => setActionModal((prev) => ({ ...prev, remarks: e.target.value }))}
              placeholder={
                actionModal.targetStatus === "CHEQUE_REJECTED"
                  ? "e.g. Cheque bounced, signature mismatch..."
                  : "e.g. Cleared in HDFC Bank..."
              }
            />
          </div>
        )}
      </CommonModal>
    </div>
  );
};

export default SalesRepChequeTransfersPage;
