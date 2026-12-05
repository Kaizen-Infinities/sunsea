import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { FaSave, FaEraser } from "react-icons/fa";
import BackButton from "../../../components/ui/BackButton/BackButton";
import CustomButton from "../../../components/ui/Button/Button";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import TimePickerInput from "../../../components/form/TimePickerInput/TimePickerInput";
import AutocompleteInput, {
  type AutocompleteOption,
} from "../../../components/form/AutocompleteInput/AutocompleteInput";
import BusyItemsTable, {
  type BusyColumn,
} from "../../../components/form/OrderItemsTable/BusyItemsTable";
import CommonLoader from "../../../components/ui/Loader/CommonLoader";
import RecordAuditInfo, { type AuditData } from "../../../components/ui/RecordAuditInfo/RecordAuditInfo";
import { usePermission } from "../../../hooks/usePermission";
import { useFormShortcuts } from "../../../hooks/useFormShortcuts";
import { useFormKeyboardNav } from "../../../hooks/useFormKeyboardNav";
import { telecallerService } from "../../../services/telecallerService";
import {
  CALL_STATUS_OPTIONS,
  CALL_PURPOSE_OPTIONS,
  type Telecaller,
  type TelecallerCallStatus,
} from "../../../types/telecaller.types";

interface CallSheetRow {
  id?: string;
  customerId: string;
  callTime: string;
  callStatus: TelecallerCallStatus;
  callPurpose: string;
  callOutcome: string;
  callNotes: string;
  followUpDate: string;
}

function getTodayYMD(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getCurrentTimeHM(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const createEmptyRow = (): CallSheetRow => ({
  customerId: "",
  callTime: getCurrentTimeHM(),
  callStatus: "ANSWERED",
  callPurpose: "Payment Follow-up",
  callOutcome: "",
  callNotes: "",
  followUpDate: "",
});

export const TelecallerCallCreatePage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const navState = (location.state as any) || {};
  const editingCall = navState.editingCall || null;
  const prefillCustomerId: string | undefined = navState.prefillCustomerId;
  const followUpIdToResolve: string | undefined = navState.followUpIdToResolve;
  const { isSuperAdmin } = usePermission();
  const formRef = useRef<HTMLDivElement>(null);
  const handleFormKeyDown = useFormKeyboardNav(formRef);

  const [callDate, setCallDate] = useState<string>(getTodayYMD());
  const [telecallers, setTelecallers] = useState<Telecaller[]>([]);
  const [selectedTelecallerId, setSelectedTelecallerId] = useState<string>("");
  const [customers, setCustomers] = useState<any[]>([]);
  const [rows, setRows] = useState<CallSheetRow[]>(() => {
    if (editingCall) {
      const dt = new Date(editingCall.calledAt);
      const pad = (n: number) => String(n).padStart(2, "0");
      return [
        {
          customerId: editingCall.customerId,
          callTime: `${pad(dt.getHours())}:${pad(dt.getMinutes())}`,
          callStatus: editingCall.callStatus,
          callPurpose: editingCall.callPurpose || "Payment Follow-up",
          callOutcome: editingCall.callOutcome || "",
          callNotes: editingCall.callNotes || "",
          followUpDate: editingCall.triggeredFollowUps?.[0]?.scheduledAt
            ? String(editingCall.triggeredFollowUps[0].scheduledAt).slice(0, 10)
            : "",
        },
      ];
    }
    if (prefillCustomerId) {
      return [{ ...createEmptyRow(), customerId: prefillCustomerId }];
    }
    return [createEmptyRow()];
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sheetAuditData, setSheetAuditData] = useState<AuditData | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      telecallerService.getMyCustomers(),
      isSuperAdmin ? telecallerService.getAll({ pageSize: 200 }) : Promise.resolve({ data: [] }),
    ])
      .then(([custRes, tcRes]) => {
        setCustomers(custRes.map((r) => r.customer));
        const tcList = tcRes.data || [];
        setTelecallers(tcList);
        if (isSuperAdmin && tcList.length > 0) {
          setSelectedTelecallerId(tcList[0].id);
        }
      })
      .catch(() => toast.error("Failed to load customers"))
      .finally(() => setLoading(false));
  }, [isSuperAdmin]);

  // Load existing calls for the selected callDate (when not in single-edit or follow-up resolve mode)
  useEffect(() => {
    if (editingCall || followUpIdToResolve || prefillCustomerId) return;
    if (isSuperAdmin && !selectedTelecallerId) return;

    let cancelled = false;
    telecallerService
      .getCalls({
        telecallerId: isSuperAdmin ? selectedTelecallerId : undefined,
        startDate: callDate,
        endDate: callDate,
        pageSize: 100,
      })
      .then((res) => {
        if (cancelled) return;
        const pad = (n: number) => String(n).padStart(2, "0");
        const existingRows: CallSheetRow[] = (res.data || []).map((c) => {
          const dt = new Date(c.calledAt);
          return {
            id: c.id,
            customerId: c.customerId,
            callTime: `${pad(dt.getHours())}:${pad(dt.getMinutes())}`,
            callStatus: c.callStatus,
            callPurpose: c.callPurpose || "Payment Follow-up",
            callOutcome: c.callOutcome || "",
            callNotes: c.callNotes || "",
            followUpDate: c.triggeredFollowUps?.[0]?.scheduledAt
              ? String(c.triggeredFollowUps[0].scheduledAt).slice(0, 10)
              : "",
          };
        });
        setRows([...existingRows, createEmptyRow()]);
        const callsList = res.data || [];
        if (callsList.length > 0) {
          const firstCall = callsList[callsList.length - 1];
          const combinedHistory = callsList
            .flatMap((c: any) =>
              Array.isArray(c.editHistory) && c.editHistory.length > 0
                ? c.editHistory
                : c.createdBy
                  ? [{ updatedBy: c.createdBy, updatedByName: c.createdByName, updatedAt: c.createdAt }]
                  : []
            )
            .sort(
              (a: any, b: any) =>
                new Date(a.updatedAt || 0).getTime() - new Date(b.updatedAt || 0).getTime()
            );
          setSheetAuditData({
            createdBy: firstCall.createdByName || firstCall.createdBy || undefined,
            createdAt: firstCall.createdAt,
            editHistory: combinedHistory,
          });
        } else {
          setSheetAuditData(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRows([createEmptyRow()]);
          setSheetAuditData(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [callDate, selectedTelecallerId, isSuperAdmin, editingCall, followUpIdToResolve, prefillCustomerId]);

  const firstEmptyIndex = useMemo(() => {
    const idx = rows.findIndex((r) => !r.customerId);
    return idx >= 0 ? idx : 0;
  }, [rows]);

  // Auto-focus first empty Customer cell once loaded
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => {
      const cellInput = document.querySelector(
        `[data-r="${firstEmptyIndex}"][data-c="0"] input`
      ) as HTMLInputElement | null;
      cellInput?.focus();
    }, 100);
    return () => clearTimeout(timer);
  }, [loading, firstEmptyIndex]);

  const customerOptions: AutocompleteOption[] = useMemo(
    () =>
      customers.map((c) => ({
        value: String(c.id),
        label: `${c.displayName || c.firmName} (${c.customerCode || ""})`,
      })),
    [customers]
  );

  const columns: BusyColumn<CallSheetRow>[] = useMemo(
    () => [
      {
        key: "customerId",
        header: "Customer",
        width: "1.4fr",
        render: (row, index, update) => (
          <div style={{ display: "contents" }} data-enter-opens-autocomplete="true">
            <AutocompleteInput
              inline
              showOnlyOnSearch
              dataNavDefault={index === firstEmptyIndex}
              name={`calls.${index}.customerId`}
              value={row.customerId}
              options={customerOptions}
              placeholder="Type to search..."
              onChange={(val) => update({ customerId: val })}
            />
          </div>
        ),
      },
      {
        key: "callTime",
        header: "Time",
        width: "120px",
        align: "center",
        render: (row, index, update) => (
          <TimePickerInput
            inline
            name={`calls.${index}.callTime`}
            value={row.callTime}
            onChange={(val) => update({ callTime: val })}
          />
        ),
      },
      {
        key: "callStatus",
        header: "Call Status",
        width: "160px",
        render: (row, index, update) => (
          <div style={{ display: "contents" }} data-enter-opens-autocomplete="true">
            <AutocompleteInput
              inline
              name={`calls.${index}.callStatus`}
              value={row.callStatus}
              options={CALL_STATUS_OPTIONS}
              placeholder="Status..."
              onChange={(val) => update({ callStatus: (val || "ANSWERED") as TelecallerCallStatus })}
            />
          </div>
        ),
      },
      {
        key: "callPurpose",
        header: "Purpose",
        width: "180px",
        render: (row, index, update) => (
          <div style={{ display: "contents" }} data-enter-opens-autocomplete="true">
            <AutocompleteInput
              inline
              name={`calls.${index}.callPurpose`}
              value={row.callPurpose}
              options={CALL_PURPOSE_OPTIONS}
              placeholder="Purpose..."
              onChange={(val) => update({ callPurpose: val || "Payment Follow-up" })}
            />
          </div>
        ),
      },
      {
        key: "callOutcome",
        header: "Outcome",
        width: "150px",
        render: (row, _index, update) => (
          <input
            type="text"
            value={row.callOutcome}
            onChange={(e) => update({ callOutcome: e.target.value })}
            placeholder="Outcome..."
            className="w-full bg-transparent text-[13px] text-ink outline-none border-none p-0 h-full"
          />
        ),
      },
      {
        key: "callNotes",
        header: "Notes",
        width: "1fr",
        render: (row, _index, update) => (
          <input
            type="text"
            value={row.callNotes}
            onChange={(e) => update({ callNotes: e.target.value })}
            placeholder="Conversation notes..."
            className="w-full bg-transparent text-[13px] text-ink outline-none border-none p-0 h-full"
          />
        ),
      },
      {
        key: "followUpDate",
        header: "Follow-up Date",
        width: "165px",
        align: "center",
        render: (row, index, update) => (
          <DatePickerCalendar
            inline
            name={`calls.${index}.followUpDate`}
            value={row.followUpDate}
            placeholder="dd-mm-yyyy"
            onChange={(e) => update({ followUpDate: e.target.value })}
          />
        ),
      },
    ],
    [customerOptions, firstEmptyIndex]
  );

  const handleClear = () => {
    setRows([createEmptyRow()]);
  };

  const handleSave = useCallback(async () => {
    if (saving) return;
    const validEntries = rows.filter((r) => Boolean(r.customerId));
    if (validEntries.length === 0) {
      toast.warning("Please select at least one customer row to save.");
      return;
    }
    if (isSuperAdmin && !selectedTelecallerId) {
      toast.warning("Please select a Telecaller.");
      return;
    }

    setSaving(true);
    try {
      if (editingCall) {
        const first = validEntries[0];
        await telecallerService.updateCall(editingCall.id, {
          callStatus: first.callStatus,
          callPurpose: first.callPurpose,
          callOutcome: first.callOutcome.trim() || undefined,
          callNotes: first.callNotes.trim() || undefined,
        });
        toast.success("Call log updated successfully");
      } else if (followUpIdToResolve) {
        const first = validEntries[0];
        const timePart = first.callTime && /^\d{2}:\d{2}/.test(first.callTime) ? first.callTime : "10:00";
        await telecallerService.createCall({
          customerId: first.customerId,
          telecallerId: isSuperAdmin ? selectedTelecallerId : navState.telecallerId,
          calledAt: new Date(`${callDate}T${timePart}:00`).toISOString(),
          callStatus: first.callStatus,
          callPurpose: first.callPurpose,
          callOutcome: first.callOutcome.trim() || undefined,
          callNotes: first.callNotes.trim() || undefined,
          followUpIdToResolve,
          scheduleFollowUp: first.followUpDate
            ? { scheduledAt: new Date(`${first.followUpDate}T10:00:00`).toISOString(), notes: first.callNotes.trim() || undefined }
            : null,
        });
        toast.success("Callback logged and follow-up completed");
      } else {
        const existingToUpdate = validEntries.filter((r) => Boolean(r.id));
        const newEntries = validEntries.filter((r) => !r.id);

        await Promise.all(
          existingToUpdate.map((r) =>
            telecallerService.updateCall(r.id!, {
              callStatus: r.callStatus,
              callPurpose: r.callPurpose,
              callOutcome: r.callOutcome.trim() || undefined,
              callNotes: r.callNotes.trim() || undefined,
            })
          )
        );

        if (newEntries.length > 0) {
          await telecallerService.createBulkCalls({
            telecallerId: isSuperAdmin ? selectedTelecallerId : undefined,
            callDate,
            entries: newEntries.map((r) => ({
              customerId: r.customerId,
              callTime: r.callTime,
              callStatus: r.callStatus,
              callPurpose: r.callPurpose,
              callOutcome: r.callOutcome.trim() || undefined,
              callNotes: r.callNotes.trim() || undefined,
              followUpDate: r.followUpDate || null,
            })),
          });
        }
        toast.success(
          newEntries.length > 0
            ? `${newEntries.length} new call(s) saved`
            : "Call logs updated successfully"
        );
      }
      navigate("/telecallers/workspace");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save call logs");
    } finally {
      setSaving(false);
    }
  }, [saving, rows, isSuperAdmin, selectedTelecallerId, callDate, navigate]);

  const handleRemoveActiveRow = useCallback(() => {
    const activeCell = document.activeElement?.closest("[data-r]") as HTMLElement | null;
    const rowIdxAttr = activeCell?.getAttribute("data-r");
    const rowIdx = rowIdxAttr ? Number(rowIdxAttr) : rows.length - 1;
    if (rows.length <= 1) {
      setRows([createEmptyRow()]);
      return;
    }
    setRows((prev) => prev.filter((_, idx) => idx !== rowIdx));
  }, [rows.length]);

  useFormShortcuts({
    onSave: handleSave,
    onDelete: handleRemoveActiveRow,
  });

  if (loading) {
    return (
      <div className="py-20">
        <CommonLoader />
      </div>
    );
  }

  const enteredCount = rows.filter((r) => Boolean(r.customerId)).length;
  const activeAuditData: AuditData | null = editingCall
    ? {
        createdBy: editingCall.createdByName || editingCall.createdBy || undefined,
        createdAt: editingCall.createdAt,
        editHistory: editingCall.editHistory,
      }
    : sheetAuditData;

  return (
    <div ref={formRef} onKeyDown={handleFormKeyDown} className="w-full p-4 sm:p-5">
      <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-line">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-ink">
                {editingCall ? "Edit Call Log" : "Telecaller Call Entry"}
              </h2>
              <span className="text-xs font-semibold text-accent">*{callDate}</span>
            </div>
            {activeAuditData && (
              <RecordAuditInfo
                auditData={activeAuditData}
                title={editingCall ? `Call Log (${editingCall.callPurpose})` : `Call Entries (${callDate})`}
              />
            )}
          </div>
          <BackButton to="/telecallers/workspace" />
        </div>

        {/* Date & Telecaller Bar */}
        <div className="flex flex-wrap items-end gap-4 px-5 py-4 border-b border-line bg-card-2/30">
          <div className="w-56">
            <DatePickerCalendar
              label="CALL DATE *"
              name="callDate"
              value={callDate}
              onChange={(e) => setCallDate(e.target.value)}
            />
          </div>
          {isSuperAdmin && (
            <div className="w-64">
              <SelectInput
                label="TELECALLER *"
                name="telecallerId"
                value={selectedTelecallerId}
                noMargin
                onChange={(e) => setSelectedTelecallerId(e.target.value)}
                options={[
                  { value: "", label: "Select Telecaller..." },
                  ...telecallers.map((t) => ({
                    value: t.id,
                    label: `${t.employee?.fullName || t.telecallerCode} (${t.telecallerCode})`,
                  })),
                ]}
              />
            </div>
          )}
        </div>

        {/* BusyItemsTable (exact Sales Order reusable sheet table) */}
        <div className="p-5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Call Entries</span>
            <span className="text-xs text-ink-subtle">{enteredCount} customer(s) entered</span>
          </div>
          <BusyItemsTable
            columns={columns}
            rows={rows}
            onChange={setRows}
            onAdd={() => setRows((prev) => [...prev, createEmptyRow()])}
            onRemove={(i) => setRows((prev) => prev.filter((_, idx) => idx !== i))}
            emptyRow={createEmptyRow()}
            editable
            isRowDeletable={() => rows.length > 1}
            visibleRows={10}
            rowHeight={44}
            showTotals={[{ colKey: "customerId", value: `${enteredCount} Call(s)` }]}
          />
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 px-5 py-3.5 border-t border-line bg-card-2/30">
          <CustomButton
            variant="danger"
            icon={FaEraser}
            text="Clear"
            onClick={handleClear}
            disabled={saving}
          />
          <CustomButton
            variant="primary"
            icon={FaSave}
            text={saving ? "Saving..." : "Save Calls"}
            onClick={handleSave}
            disabled={saving}
          />
        </div>
      </div>
    </div>
  );
};

export default TelecallerCallCreatePage;
