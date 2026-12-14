import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  FaCheck,
  FaBell,
  FaChevronLeft,
  FaChevronRight,
  FaCalendarAlt,
  FaWallet,
  FaUniversity,
  FaMoneyCheckAlt,
  FaBook,
  FaMoneyBillWave,
  FaCamera,
  FaQrcode,
  FaEye,
  FaTimes,
} from "react-icons/fa";
import { toast } from "react-toastify";
import CustomButton from "../../../components/ui/Button/Button";
import BackButton from "../../../components/ui/BackButton/BackButton";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import AutocompleteInput, {
  type AutocompleteOption,
} from "../../../components/form/AutocompleteInput/AutocompleteInput";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import DecimalCell from "../../../components/form/DecimalCell/DecimalCell";
import CommonLoader from "../../../components/ui/Loader/CommonLoader";
import CommonConfirmModal from "../../../components/ui/CommonConfirmModal/CommonConfirmModal";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import BusyItemsTable, {
  type BusyColumn,
} from "../../../components/form/OrderItemsTable/BusyItemsTable";
import { usePermission } from "../../../hooks/usePermission";
import { salesRepService } from "../../../services/salesRepService";
import SalesRepHandoverModal from "../components/SalesRepHandoverModal";
import { useSocket } from "../../../providers/SocketProvider";
import { getImageUrl } from "../../../utils/ImageUrls";
import type {
  SalesRep,
  AllocatedCustomer,
  DailyEntryDraft,
  PaymentMode,
  SalesRepReminder,
} from "../../../types/salesRep.types";

const PAYMENT_MODE_OPTIONS: AutocompleteOption[] = [
  { value: "CASH", label: "Cash", selectedLabel: "Cash" },
  { value: "UPI", label: "UPI / QR", selectedLabel: "UPI / QR" },
  { value: "CHEQUE", label: "Cheque", selectedLabel: "Cheque" },
];

const EMPTY_ROW: DailyEntryDraft = {
  customerId: "",
  collectedAmount: 0,
  paymentMode: "CASH",
  referenceNo: "",
  chequePhotoUrl: null,
  chequePhotoFileId: null,
  promisedDate: "",
  remarks: "",
  status: "COMPLETED",
};

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const SalesRepDailyLogPage: React.FC = () => {
  const navigate = useNavigate();
  const { id: routeRepId } = useParams<{ id?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const { can } = usePermission();
  const canCreate = can("sales-rep-daily-log.create");
  const canEdit = can("sales-rep-daily-log.edit");
  const canDelete = can("sales-rep-daily-log.delete");
  const canExport = can("sales-rep-daily-log.export");
  const canViewReminders = can("sales-rep-reminders.view");

  // Helper to determine whether a specific row can be edited
  const isRowEditable = useCallback(
    (row: DailyEntryDraft) => {
      // Existing server entry requires EDIT permission
      if (row.id) {
        return canEdit;
      }
      // New unsaved entry requires CREATE permission
      return canCreate;
    },
    [canCreate, canEdit]
  );

  // Active Date (defaults to search param or today)
  const [currentDate, setCurrentDate] = useState<string>(
    searchParams.get("date") || getTodayString()
  );

  // Active Sales Rep
  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);
  const [selectedRepId, setSelectedRepId] = useState<string>(routeRepId || "");
  const [loadingReps, setLoadingReps] = useState(false);

  // Allocated Customers for the selected rep
  const [allocatedCustomers, setAllocatedCustomers] = useState<AllocatedCustomer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  // Entries for the day
  const [entries, setEntries] = useState<DailyEntryDraft[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSavingRef = useRef(false);

  // Delete modal state
  const [deleteConfirmIndex, setDeleteConfirmIndex] = useState<number | null>(null);

  // Cash Handover / Settlement Modal State
  const [showHandoverModal, setShowHandoverModal] = useState(false);

  // Cheque Photo Upload & Preview State
  const [uploadingRowIndex, setUploadingRowIndex] = useState<number | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  console.log(previewPhotoUrl,'previewPhotoUrl')

  const { socket } = useSocket();

  // Load Sales Reps
  const loadSalesReps = useCallback(async () => {
    setLoadingReps(true);
    try {
      const res = await salesRepService.fetchAll({ pageSize: 100, status: "Active" });
      const list = res.data || [];
      setSalesReps(list);
      if (!selectedRepId && list.length > 0) {
        setSelectedRepId(routeRepId || list[0].id);
      }
    } catch {
      // ignore
    } finally {
      setLoadingReps(false);
    }
  }, [routeRepId, selectedRepId]);

  useEffect(() => {
    loadSalesReps();
  }, [loadSalesReps]);

  // Load Allocated Customers for selected Sales Rep
  const loadAllocatedCustomers = useCallback(async () => {
    if (!selectedRepId) {
      setAllocatedCustomers([]);
      return;
    }
    setLoadingCustomers(true);
    try {
      const data = await salesRepService.fetchAllocatedCustomers(selectedRepId);
      setAllocatedCustomers(data || []);
    } catch {
      setAllocatedCustomers([]);
    } finally {
      setLoadingCustomers(false);
    }
  }, [selectedRepId]);

  useEffect(() => {
    loadAllocatedCustomers();
  }, [loadAllocatedCustomers]);

  // Load Daily Entries for the selected Rep and Date
  const loadDailyEntries = useCallback(async () => {
    if (!selectedRepId || !currentDate) return;
    setLoadingEntries(true);
    try {
      const res = await salesRepService.fetchDailyEntries(selectedRepId, currentDate);
      const serverEntries: DailyEntryDraft[] = (res.entries || []).map((e: any) => {
        const custBal = Number(e.customer?.outstandingAmount || 0);
        const collectedAmt = Number(e.collectedAmount || 0);
        const mode = (e.paymentMode || "CASH").toUpperCase();
        const affectsLedger = mode !== "CHEQUE" && mode !== "FOLLOWUP_ONLY";
        return {
          id: e.id,
          customerId: e.customerId,
          customerCode: e.customer?.customerCode || "",
          customerName: e.customer?.firmName || e.customer?.displayName || "",
          outstandingAmount: custBal,
          initialOutstanding: custBal + (affectsLedger ? collectedAmt : 0),
          ledgerId: e.customer?.ledgerId || null,
          city: e.customer?.city || "",
          collectedAmount: collectedAmt,
          paymentMode: e.paymentMode || "CASH",
          referenceNo: e.referenceNo || "",
          chequePhotoUrl: e.chequePhotoUrl || null,
          chequePhotoFileId: e.chequePhotoFileId || null,
          promisedDate: e.promisedDate || "",
          remarks: e.remarks || "",
          status: e.status || "COMPLETED",
        };
      });

      if (serverEntries.length > 0) {
        setEntries(canCreate ? [...serverEntries, { ...EMPTY_ROW }] : serverEntries);
      } else {
        setEntries(canCreate ? [{ ...EMPTY_ROW }] : []);
      }
    } catch {
      setEntries(canCreate ? [{ ...EMPTY_ROW }] : []);
    } finally {
      setLoadingEntries(false);
    }
  }, [selectedRepId, currentDate, canCreate]);

  // Active Reminders Count for selected Sales Rep
  const [repRemindersCount, setRepRemindersCount] = useState<number>(0);

  const loadRepRemindersCount = useCallback(async () => {
    if (!selectedRepId || !canViewReminders) {
      setRepRemindersCount(0);
      return;
    }
    try {
      const data = await salesRepService.fetchReminders(selectedRepId);
      setRepRemindersCount(Array.isArray(data) ? data.length : 0);
    } catch {
      setRepRemindersCount(0);
    }
  }, [selectedRepId, canViewReminders]);

  useEffect(() => {
    loadRepRemindersCount();
  }, [loadRepRemindersCount]);

  useEffect(() => {
    loadDailyEntries();
  }, [loadDailyEntries]);

  // Real-time socket sync for Sales Rep Daily Sheet
  useEffect(() => {
    if (!socket) return;

    const handleDailyUpdate = (payload?: any) => {
      if (!payload?.salesRepId || payload.salesRepId === selectedRepId) {
        loadDailyEntries();
      }
    };

    const handleRepUpdate = (payload?: any) => {
      loadSalesReps();
      if (!payload?.id || payload.id === selectedRepId) {
        loadAllocatedCustomers();
      }
    };

    const handleReminderUpdate = () => {
      loadRepRemindersCount();
    };

    socket.on("salesRep:dailyEntryUpdated", handleDailyUpdate);
    socket.on("salesRep:handoverRecorded", handleDailyUpdate);
    socket.on("salesRep:created", handleRepUpdate);
    socket.on("salesRep:updated", handleRepUpdate);
    socket.on("salesRep:reminderCreated", handleReminderUpdate);
    socket.on("salesRep:reminderResolved", handleReminderUpdate);
    socket.on("salesRep:reminderUpdated", handleReminderUpdate);

    return () => {
      socket.off("salesRep:dailyEntryUpdated", handleDailyUpdate);
      socket.off("salesRep:handoverRecorded", handleDailyUpdate);
      socket.off("salesRep:created", handleRepUpdate);
      socket.off("salesRep:updated", handleRepUpdate);
      socket.off("salesRep:reminderCreated", handleReminderUpdate);
      socket.off("salesRep:reminderResolved", handleReminderUpdate);
      socket.off("salesRep:reminderUpdated", handleReminderUpdate);
    };
  }, [socket, selectedRepId, loadDailyEntries, loadSalesReps, loadAllocatedCustomers, loadRepRemindersCount]);

  // Auto-focus keyboard on the active/empty entry row upon loading the sheet
  useEffect(() => {
    if (loadingEntries || loadingCustomers || entries.length === 0 || !canCreate) return;

    const timer = setTimeout(() => {
      // Find the first row ready for input (empty customer)
      const emptyIdx = entries.findIndex((e) => !e.customerId || e.customerId.trim() === "");
      const targetIdx = emptyIdx !== -1 ? emptyIdx : entries.length - 1;

      const targetInput = document.querySelector<HTMLInputElement>(
        `input[name="entry-${targetIdx}-customerId"], [data-r="${targetIdx}"][data-c="0"] input`
      );
      if (targetInput && document.activeElement !== targetInput) {
        targetInput.focus();
      }
    }, 120);

    return () => clearTimeout(timer);
  }, [loadingEntries, loadingCustomers, selectedRepId, currentDate, canCreate]);

  // Customer map for rapid lookup
  const customerMap = useMemo(() => {
    const map = new Map<string, AllocatedCustomer>();
    allocatedCustomers.forEach((c) => map.set(c.id, c));
    return map;
  }, [allocatedCustomers]);

  // Customer options for AutocompleteInput (shows live remaining balance in the tag)
  const customerAutocompleteOptions: AutocompleteOption[] = useMemo(() => {
    return allocatedCustomers.map((cust) => {
      const savedTotalForCustomer = entries.reduce(
        (sum, e) => (e.id && e.customerId === cust.id ? sum + Number(e.collectedAmount || 0) : sum),
        0
      );
      const totalCollectedOnSheet = entries.reduce(
        (sum, e) => (e.customerId === cust.id ? sum + Number(e.collectedAmount || 0) : sum),
        0
      );
      const baseBal = Number(cust.outstandingAmount || 0) + savedTotalForCustomer;
      const latestBal = baseBal - totalCollectedOnSheet;
      const isCr = latestBal < 0;
      const absBal = Math.abs(latestBal);
      const balStr = `${absBal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}${isCr ? " Cr" : ""}`;

      return {
        value: cust.id,
        label: `${cust.firmName || cust.displayName} (${cust.customerCode})`,
        selectedLabel: `${cust.firmName || cust.displayName} (${cust.customerCode})`,
        info: (
          <div className="flex items-center gap-2 text-[11px]">
            {cust.city && <span className="text-ink-subtle">{cust.city}</span>}
            <span
              className={`font-mono font-bold ${
                latestBal > 0 ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"
              }`}
            >
              Bal: ₹{balStr}
            </span>
          </div>
        ),
      };
    });
  }, [allocatedCustomers, entries]);

  // Rep Options for Rep Switcher
  const repOptions = useMemo(() => {
    return salesReps.map((r) => ({
      value: r.id,
      label: `${r.employee?.fullName || "—"} (${r.repCode})`,
    }));
  }, [salesReps]);

  // Currently selected rep
  const currentRep = useMemo(() => {
    return salesReps.find((r) => r.id === selectedRepId);
  }, [salesReps, selectedRepId]);

  // Summary Calculations (Cash, UPI, Cheque)
  const cashAmount = useMemo(() => {
    return entries.reduce((acc, row) => {
      const mode = (row.paymentMode || "CASH").toUpperCase();
      return mode === "CASH" ? acc + (Number(row.collectedAmount) || 0) : acc;
    }, 0);
  }, [entries]);

  const upiStats = useMemo(() => {
    return entries.reduce(
      (acc, row) => {
        const mode = (row.paymentMode || "CASH").toUpperCase();
        const amt = Number(row.collectedAmount) || 0;
        if (mode === "UPI") {
          acc.amount += amt;
          if (amt > 0) acc.count += 1;
        }
        return acc;
      },
      { amount: 0, count: 0 }
    );
  }, [entries]);
  const upiAmount = upiStats.amount;

  const chequeStats = useMemo(() => {
    return entries.reduce(
      (acc, row) => {
        const mode = (row.paymentMode || "CASH").toUpperCase();
        const amt = Number(row.collectedAmount) || 0;
        if (mode === "CHEQUE") {
          acc.amount += amt;
          if (amt > 0) acc.count += 1;
        }
        return acc;
      },
      { amount: 0, count: 0 }
    );
  }, [entries]);
  const chequeAmount = chequeStats.amount;

  const totalCollectedAmount = useMemo(() => {
    return cashAmount + upiAmount + chequeAmount;
  }, [cashAmount, upiAmount, chequeAmount]);

  const activeVisitsCount = useMemo(() => {
    return entries.filter((row) => row.customerId && row.customerId.trim()).length;
  }, [entries]);

  const promisedCount = useMemo(() => {
    return entries.filter((row) => row.promisedDate && row.promisedDate.trim()).length;
  }, [entries]);

  // Date Navigation Handlers
  const handleDateChange = (newDateStr: string) => {
    setCurrentDate(newDateStr);
    setSearchParams({ date: newDateStr });
  };

  const handlePrevDay = () => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() - 1);
    const yr = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const dy = String(d.getDate()).padStart(2, "0");
    handleDateChange(`${yr}-${mo}-${dy}`);
  };

  const handleNextDay = () => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() + 1);
    const yr = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const dy = String(d.getDate()).padStart(2, "0");
    handleDateChange(`${yr}-${mo}-${dy}`);
  };

  const handleToday = () => {
    handleDateChange(getTodayString());
  };

  // Open dedicated Reminders Page
  const handleOpenReminders = () => {
    if (selectedRepId) {
      navigate(`/sales-reps/${selectedRepId}/reminders`);
    } else {
      navigate("/sales-reps/reminders");
    }
  };

  const isToday = currentDate === getTodayString();

  // Add Row
  const handleAddRow = () => {
    if (!canCreate) return;
    setEntries((prev) => [...prev, { ...EMPTY_ROW }]);
  };

  const handleRemoveRow = (index: number) => {
    const row = entries[index];
    if (!row) return;
    if (row.id) {
      if (!canDelete) return;
      setDeleteConfirmIndex(index);
    } else {
      if (!canCreate) return;
      setEntries((prev) => {
        const next = prev.filter((_, i) => i !== index);
        return canCreate && next.length === 0 ? [{ ...EMPTY_ROW }] : next;
      });
    }
  };

  const confirmDeleteServerEntry = async () => {
    if (!canDelete || deleteConfirmIndex === null || !selectedRepId) return;
    const row = entries[deleteConfirmIndex];
    if (!row.id) return;
    try {
      await salesRepService.deleteDailyEntry(selectedRepId, row.id);
      toast.success("Entry deleted & customer balance restored successfully");
      setEntries((prev) => {
        const next = prev.filter((_, i) => i !== deleteConfirmIndex);
        return canCreate && next.length === 0 ? [{ ...EMPTY_ROW }] : next;
      });
      setDeleteConfirmIndex(null);
      // Refresh allocated customers to restore balance in dropdown
      try {
        const refreshedCust = await salesRepService.fetchAllocatedCustomers(selectedRepId);
        setAllocatedCustomers(refreshedCust || []);
      } catch {}
      await loadRepRemindersCount();
    } catch {
      toast.error("Failed to delete entry");
    }
  };

  // Save Day Sheet
  const handleSaveSheet = async () => {
    if (isSavingRef.current || isSubmitting) {
      return;
    }
    if (!canCreate && !canEdit) {
      toast.error("You do not have permission to save or create entries");
      return;
    }
    if (!selectedRepId) {
      toast.error("Please select a Sales Representative");
      return;
    }

    const validEntries = entries.filter((row) => row.customerId && row.customerId.trim());
    if (validEntries.length === 0) {
      toast.error("Please select at least one customer entry");
      return;
    }

    const emptyDataRowIdx = entries.findIndex(
      (row) =>
        row.customerId &&
        row.customerId.trim() &&
        !row.id &&
        Number(row.collectedAmount || 0) <= 0 &&
        !row.promisedDate?.trim() &&
        !row.referenceNo?.trim() &&
        !row.remarks?.trim()
    );
    if (emptyDataRowIdx !== -1) {
      const r = entries[emptyDataRowIdx];
      toast.error(
        `Row ${emptyDataRowIdx + 1}${r.customerName ? ` (${r.customerName})` : ""}: Please enter Collected Amount, Promised Date, or Remarks`
      );
      return;
    }

    const missingChequePhotoIdx = entries.findIndex(
      (row) =>
        row.customerId &&
        row.customerId.trim() &&
        row.paymentMode === "CHEQUE" &&
        Number(row.collectedAmount || 0) > 0 &&
        !row.chequePhotoUrl
    );
    if (missingChequePhotoIdx !== -1) {
      const r = entries[missingChequePhotoIdx];
      toast.error(
        `Row ${missingChequePhotoIdx + 1}${r.customerName ? ` (${r.customerName})` : ""}: Please upload a cheque photo`
      );
      return;
    }

    isSavingRef.current = true;
    setIsSubmitting(true);
    try {
      const payload = {
        date: currentDate,
        entries: validEntries.map((row) => ({
          id: row.id,
          customerId: row.customerId,
          collectedAmount: Number(row.collectedAmount) || 0,
          paymentMode: row.paymentMode,
          referenceNo: row.referenceNo || null,
          chequePhotoUrl: row.paymentMode === "CHEQUE" ? row.chequePhotoUrl || null : null,
          chequePhotoFileId: row.paymentMode === "CHEQUE" ? row.chequePhotoFileId || null : null,
          promisedDate: row.promisedDate || null,
          remarks: row.remarks || null,
          status: row.status || "COMPLETED",
        })),
      };

      const updated = await salesRepService.saveDailyEntries(selectedRepId, payload);
      toast.success(
        `Daily sheet saved! Total Collected: ₹${(
          updated.summary?.totalCollected || 0
        ).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`
      );

      // Refresh allocated customers so customer dropdown balances immediately reflect updated outstanding
      try {
        const refreshedCust = await salesRepService.fetchAllocatedCustomers(selectedRepId);
        setAllocatedCustomers(refreshedCust || []);
      } catch {}

      // Refresh daily entries with linked vouchers & updated ledger info
      await loadDailyEntries();
      await loadRepRemindersCount();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save daily entries");
    } finally {
      isSavingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Keyboard shortcuts: F2 and Ctrl+S to save Day Book sheet
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showHandoverModal) return;
      if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        e.stopPropagation();
        handleSaveSheet();
      } else if (e.key === "F2") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        handleSaveSheet();
      }
    };
    const handleSaveEvent = () => {
      if (showHandoverModal) return;
      handleSaveSheet();
    };

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("fkey-save", handleSaveEvent);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("fkey-save", handleSaveEvent);
    };
  }, [handleSaveSheet, showHandoverModal]);

  // ── BusyItemsTable Column Definitions ──────────────────────────────────
  const routeColumns: BusyColumn<DailyEntryDraft>[] = useMemo(() => {
    return [
      {
        key: "customerId",
        header: "Customer *",
        width: "2.2fr",
        render: (row, index, update) => {
          const editable = isRowEditable(row);
          if (!editable) {
            if (!row.customerId) {
              return <span className="text-ink-subtle text-xs px-2">—</span>;
            }
            return (
              <div className="flex flex-col justify-center px-2 py-1">
                <span className="text-xs font-semibold text-ink truncate">
                  {row.customerName || "—"}
                </span>
                {row.city && (
                  <span className="text-[10px] text-ink-subtle">{row.city}</span>
                )}
              </div>
            );
          }
          return (
            <AutocompleteInput
              inline
              name={`entry-${index}-customerId`}
              value={row.customerId || ""}
              options={customerAutocompleteOptions}
              placeholder="Type to search assigned customer..."
              onChange={(cid) => {
                const selectedCust = customerMap.get(cid);
                const baseBal = Number(selectedCust?.outstandingAmount || 0);
                update({
                  customerId: cid,
                  customerCode: selectedCust?.customerCode || "",
                  customerName: selectedCust?.firmName || selectedCust?.displayName || "",
                  outstandingAmount: baseBal,
                  initialOutstanding: baseBal,
                  ledgerId: selectedCust?.ledgerId || null,
                  city: selectedCust?.city || "",
                });
                // If selecting customer in the last row, automatically append a blank row so the table grows continuously
                if (canCreate && index === entries.length - 1 && cid) {
                  setEntries((prev) => [...prev, { ...EMPTY_ROW }]);
                }
              }}
            />
          );
        },
      },
      {
        key: "outstandingAmount",
        header: "Outstanding",
        width: "125px",
        align: "right",
        editable: false,
        render: (row, index) => {
          if (!row.customerId) {
            return <span className="text-ink-subtle text-xs">—</span>;
          }
          const cust = customerMap.get(row.customerId);
          const baseBal = Number(cust?.outstandingAmount ?? row.outstandingAmount ?? 0);

          // Calculate total already saved in DB for this customer on this sheet (excluding CHEQUE, which doesn't affect customer ledger)
          const savedTotalForCustomer = entries.reduce(
            (sum, e) =>
              e.id &&
              e.customerId === row.customerId &&
              e.paymentMode !== "CHEQUE" &&
              e.paymentMode !== "FOLLOWUP_ONLY"
                ? sum + Number(e.collectedAmount || 0)
                : sum,
            0
          );
          const customerStartingBal = baseBal + savedTotalForCustomer;

          // Deduct ledger-affecting collections from prior rows for this customer to get this row's opening balance
          const priorCollectedForCust = entries
            .slice(0, index)
            .reduce(
              (sum, prev) =>
                prev.customerId === row.customerId &&
                prev.paymentMode !== "CHEQUE" &&
                prev.paymentMode !== "FOLLOWUP_ONLY"
                  ? sum + Number(prev.collectedAmount || 0)
                  : sum,
              0
            );

          const rowOpeningOutstanding = customerStartingBal - priorCollectedForCust;
          const isCr = rowOpeningOutstanding < 0;
          const absBal = Math.abs(rowOpeningOutstanding);
          const balStr = `${absBal.toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}${isCr ? " Cr" : ""}`;

          return (
            <span
              className={`font-mono text-xs font-bold ${
                rowOpeningOutstanding > 0 ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"
              }`}
            >
              ₹{balStr}
            </span>
          );
        },
      },
      {
        key: "collectedAmount",
        header: "Collected (₹)",
        width: "135px",
        align: "right",
        render: (row, _index, update) => {
          const editable = isRowEditable(row);
          if (!editable) {
            return (
              <span className="font-mono text-xs font-bold text-ink pr-2">
                ₹{Number(row.collectedAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </span>
            );
          }
          return (
            <DecimalCell
              value={Number(row.collectedAmount || 0)}
              onChange={(num) => update({ collectedAmount: num })}
              showEmpty={!row.customerId && !row.collectedAmount}
              placeholder="0.00"
              className="w-full bg-transparent text-[13px] text-ink font-mono text-right outline-none border-none p-0 focus:text-emerald-400 font-semibold"
            />
          );
        },
      },
      {
        key: "paymentMode",
        header: "Payment Mode",
        width: "160px",
        render: (row, index, update) => {
          const editable = isRowEditable(row);
          if (!editable) {
            return (
              <span className="text-xs font-medium text-ink px-2">
                {row.paymentMode || "CASH"}
              </span>
            );
          }
          return (
            <AutocompleteInput
              inline
              name={`entry-${index}-paymentMode`}
              value={row.paymentMode || "CASH"}
              options={PAYMENT_MODE_OPTIONS}
              placeholder="Select mode..."
              onChange={(val) => {
                const mode = (val || "CASH") as PaymentMode;
                update({
                  paymentMode: mode,
                  collectedAmount: mode === "FOLLOWUP_ONLY" ? 0 : row.collectedAmount,
                  ...(mode !== "CHEQUE" ? { chequePhotoUrl: null, chequePhotoFileId: null } : {}),
                });
              }}
            />
          );
        },
      },
      {
        key: "referenceNo",
        header: "Ref / Chq No",
        width: "140px",
        render: (row, index, update) => {
          const editable = isRowEditable(row);
          if (!editable) {
            return (
              <span className="text-xs font-mono text-ink px-2">
                {row.referenceNo || "—"}
              </span>
            );
          }
          const isCash = row.paymentMode === "CASH" || row.paymentMode === "FOLLOWUP_ONLY";
          return (
            <input
              type="text"
              data-nav
              value={row.referenceNo || ""}
              disabled={isCash}
              placeholder={isCash ? "—" : "Chq / UPI ref..."}
              onChange={(e) => update({ referenceNo: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  e.stopPropagation();
                  const next = document.querySelector<HTMLElement>(
                    `[data-r="${index}"][data-c="5"] [data-nav]:not([disabled]), [data-r="${index}"][data-c="6"] input:not([disabled]), [data-r="${index}"][data-c="6"] [data-nav]:not([disabled]), [data-r="${index}"][data-c="7"] input:not([disabled])`
                  );
                  if (next) {
                    next.focus();
                    try { (next as HTMLInputElement).select?.(); } catch {}
                  }
                } else if (e.key === "ArrowRight" && (e.currentTarget.selectionStart === e.currentTarget.value.length || isCash)) {
                  e.preventDefault();
                  e.stopPropagation();
                  const next = document.querySelector<HTMLElement>(
                    `[data-r="${index}"][data-c="5"] [data-nav]:not([disabled]), [data-r="${index}"][data-c="6"] input:not([disabled]), [data-r="${index}"][data-c="6"] [data-nav]:not([disabled]), [data-r="${index}"][data-c="7"] input:not([disabled])`
                  );
                  if (next) next.focus();
                } else if (e.key === "ArrowLeft" && (e.currentTarget.selectionStart === 0 || isCash)) {
                  e.preventDefault();
                  e.stopPropagation();
                  const prev = document.querySelector<HTMLElement>(
                    `[data-r="${index}"][data-c="3"] input:not([disabled]), [data-r="${index}"][data-c="3"] [data-nav]:not([disabled])`
                  );
                  if (prev) prev.focus();
                }
              }}
              className="w-full bg-transparent text-[12px] text-ink outline-none border-none p-0 disabled:opacity-30 disabled:cursor-not-allowed font-mono"
            />
          );
        },
      },
      {
        key: "chequePhoto",
        header: "Cheque Photo",
        width: "145px",
        align: "center",
        render: (row, index, update) => {
          const isCheque = row.paymentMode === "CHEQUE";
          if (!isCheque) {
            return <span className="text-xs text-ink-subtle">—</span>;
          }

          const editable = isRowEditable(row);
          const isUploading = uploadingRowIndex === index;

          const moveNextFromPhoto = () => {
            const next = document.querySelector<HTMLElement>(
              `[data-r="${index}"][data-c="6"] input:not([disabled]), [data-r="${index}"][data-c="6"] [data-nav]:not([disabled]), [data-r="${index}"][data-c="7"] input:not([disabled])`
            );
            if (next) {
              next.focus();
              try { (next as HTMLInputElement).select?.(); } catch {}
            }
          };

          const movePrevFromPhoto = () => {
            const prev = document.querySelector<HTMLElement>(
              `[data-r="${index}"][data-c="4"] input:not([disabled]), [data-r="${index}"][data-c="3"] input:not([disabled]), [data-r="${index}"][data-c="3"] [data-nav]:not([disabled])`
            );
            if (prev) {
              prev.focus();
              try { (prev as HTMLInputElement).select?.(); } catch {}
            }
          };

          if (row.chequePhotoUrl) {
            return (
              <div className="flex items-center justify-center gap-1.5">
                <button
                  type="button"
                  data-nav
                  onClick={() => setPreviewPhotoUrl(getImageUrl(row.chequePhotoUrl!))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Tab" || e.key === "ArrowRight") {
                      e.preventDefault();
                      e.stopPropagation();
                      moveNextFromPhoto();
                    } else if (e.key === " ") {
                      e.preventDefault();
                      e.stopPropagation();
                      setPreviewPhotoUrl(getImageUrl(row.chequePhotoUrl!));
                    } else if (e.key === "ArrowLeft") {
                      e.preventDefault();
                      e.stopPropagation();
                      movePrevFromPhoto();
                    }
                  }}
                  title="View Cheque Photo (Space or Click to preview, Enter for next field)"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 text-[11px] font-semibold transition-colors focus:outline-none focus:ring-1 focus:ring-amber-500"
                >
                  <FaEye className="w-3 h-3" />
                  <span>View</span>
                </button>
                {editable && (
                  <button
                    type="button"
                    data-nav
                    onClick={() => update({ chequePhotoUrl: null, chequePhotoFileId: null })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === "Tab" || e.key === "ArrowRight") {
                        e.preventDefault();
                        e.stopPropagation();
                        moveNextFromPhoto();
                      } else if (e.key === "ArrowLeft") {
                        e.preventDefault();
                        e.stopPropagation();
                        movePrevFromPhoto();
                      }
                    }}
                    title="Remove Cheque Photo"
                    className="p-1 rounded text-rose-500 hover:bg-rose-500/10 transition-colors focus:outline-none focus:ring-1 focus:ring-rose-500"
                  >
                    <FaTimes className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          }

          if (!editable) {
            return <span className="text-[11px] text-ink-subtle">No photo</span>;
          }

          return (
            <div className="flex items-center justify-center">
              <button
                type="button"
                data-nav
                data-enter-click
                disabled={isUploading}
                onClick={(e) => {
                  e.currentTarget.parentElement
                    ?.querySelector<HTMLInputElement>('input[type="file"]')
                    ?.click();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    // Let the native <button> activation fire onClick as a trusted user gesture to open the file dialog
                    e.stopPropagation();
                  } else if (e.key === "Tab" || e.key === "ArrowRight") {
                    e.preventDefault();
                    e.stopPropagation();
                    moveNextFromPhoto();
                  } else if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    e.stopPropagation();
                    movePrevFromPhoto();
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md border border-dashed border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 text-[11px] font-semibold cursor-pointer transition-colors focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:opacity-50"
              >
                <FaCamera className="w-3 h-3 shrink-0" />
                <span>{isUploading ? "Uploading..." : "Upload"}</span>
              </button>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                tabIndex={-1}
                disabled={isUploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file || !selectedRepId) return;
                  setUploadingRowIndex(index);
                  try {
                    const saved = await salesRepService.uploadChequePhoto(selectedRepId, file);
                    update({ chequePhotoUrl: saved.url, chequePhotoFileId: saved.fileId });
                    toast.success("Cheque photo uploaded");
                    setTimeout(() => {
                      const viewBtn = document.querySelector<HTMLElement>(
                        `[data-r="${index}"][data-c="5"] [data-nav]:not([disabled])`
                      );
                      viewBtn?.focus();
                    }, 50);
                  } catch (err: any) {
                    toast.error(err?.response?.data?.message || "Failed to upload cheque photo");
                  } finally {
                    setUploadingRowIndex(null);
                  }
                }}
              />
            </div>
          );
        },
      },
      {
        key: "promisedDate",
        header: "Promised Date",
        width: "150px",
        align: "center",
        render: (row, index, update) => {
          if (!row.customerId) {
            return <span className="text-ink-subtle text-xs px-2">—</span>;
          }
          const editable = isRowEditable(row);
          if (!editable) {
            return (
              <span className="text-xs font-mono text-ink px-2">
                {row.promisedDate ? row.promisedDate.split("T")[0] : "—"}
              </span>
            );
          }
          return (
            <div
              className="w-full h-full flex items-center justify-center"
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Tab" || e.key === "ArrowRight") {
                  e.preventDefault();
                  e.stopPropagation();
                  const next = document.querySelector<HTMLElement>(
                    `[data-r="${index}"][data-c="7"] input:not([disabled]), [data-r="${index}"][data-c="7"] [data-nav]:not([disabled])`
                  );
                  if (next) {
                    next.focus();
                    try { (next as HTMLInputElement).select?.(); } catch {}
                  }
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  e.stopPropagation();
                  const isCash = row.paymentMode === "CASH" || row.paymentMode === "FOLLOWUP_ONLY";
                  const prev = document.querySelector<HTMLElement>(
                    isCash
                      ? `[data-r="${index}"][data-c="3"] input:not([disabled]), [data-r="${index}"][data-c="2"] input:not([disabled])`
                      : `[data-r="${index}"][data-c="5"] [data-nav]:not([disabled]), [data-r="${index}"][data-c="4"] input:not([disabled]), [data-r="${index}"][data-c="3"] input:not([disabled])`
                  );
                  if (prev) prev.focus();
                }
              }}
            >
              <DatePickerCalendar
                name={`entry-${index}-promisedDate`}
                value={row.promisedDate ? row.promisedDate.split("T")[0] : ""}
                placeholder="dd-mm-yyyy"
                onChange={(e) => update({ promisedDate: e.target.value })}
              />
            </div>
          );
        },
      },
      {
        key: "remarks",
        header: "Remarks / Notes",
        width: "2.4fr",
        render: (row, index, update) => {
          const editable = isRowEditable(row);
          if (!editable) {
            return (
              <span className="text-xs text-ink px-2 truncate block">
                {row.remarks || "—"}
              </span>
            );
          }
          return (
            <input
              type="text"
              data-nav
              value={row.remarks || ""}
              placeholder="e.g. Cheque on Friday, shop closed, follow-up..."
              onChange={(e) => update({ remarks: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  e.stopPropagation();
                  const nextRowIndex = index + 1;
                  if (canCreate && nextRowIndex >= entries.length) {
                    setEntries((prev) => [...prev, { ...EMPTY_ROW }]);
                  }
                  setTimeout(() => {
                    const nextInput = document.querySelector<HTMLElement>(
                      `[data-r="${nextRowIndex}"][data-c="0"] input, input[name="entry-${nextRowIndex}-customerId"]`
                    );
                    if (nextInput) {
                      nextInput.focus();
                      try {
                        (nextInput as HTMLInputElement).select?.();
                      } catch {}
                    }
                  }, 50);
                } else if (e.key === "ArrowLeft" && e.currentTarget.selectionStart === 0) {
                  e.preventDefault();
                  e.stopPropagation();
                  const prev = document.querySelector<HTMLElement>(
                    `[data-r="${index}"][data-c="6"] input:not([disabled]), [data-r="${index}"][data-c="6"] [data-nav]:not([disabled]), [data-r="${index}"][data-c="4"] input:not([disabled]), [data-r="${index}"][data-c="3"] input:not([disabled])`
                  );
                  if (prev) prev.focus();
                }
              }}
              className="w-full bg-transparent text-[12px] text-ink outline-none border-none p-0 placeholder:text-ink-subtle/50"
            />
          );
        },
      },
    ];
  }, [customerAutocompleteOptions, customerMap, entries, isRowEditable, canCreate]);

  return (
    <div className="w-full flex-1 flex flex-col min-h-0 sales-rep-daily-compact">
      {/* Compact styling overrides matching standard ERP forms */}
      <style>{`
        .sales-rep-daily-compact label { margin-bottom: 3px !important; font-size: 11px !important; }
        .sales-rep-daily-compact input, .sales-rep-daily-compact select,
        .sales-rep-daily-compact button[role="combobox"] { height: 34px !important; min-height: 34px !important; font-size: 12px !important; }
        .sales-rep-daily-compact [data-r] input { height: 100% !important; min-height: 0 !important; font-size: 13px !important; }
        .sales-rep-daily-compact [data-r] select { height: 100% !important; min-height: 0 !important; font-size: 12px !important; }
        
        /* Table-only seamless, flat DatePickerCalendar (no imposing box or border) */
        .sales-rep-daily-compact [data-r] .relative {
          width: 100% !important;
          height: 100% !important;
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          display: flex !important;
          align-items: center !important;
        }
        .sales-rep-daily-compact [data-r] .relative input {
          height: 100% !important;
          background: transparent !important;
          border: none !important;
          border-radius: 0 !important;
          box-shadow: none !important;
          font-size: 12px !important;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
          padding: 0 22px 0 4px !important;
          color: var(--color-ink, #f1f5f9) !important;
          text-align: center !important;
        }
        .sales-rep-daily-compact [data-r] .relative input:focus {
          outline: none !important;
          border: none !important;
          box-shadow: none !important;
          background: transparent !important;
        }
        .sales-rep-daily-compact [data-r] .relative input::placeholder {
          color: var(--color-ink-subtle, #64748b) !important;
          font-size: 11px !important;
          font-style: italic;
        }
        .sales-rep-daily-compact [data-r] .relative button {
          height: 18px !important;
          width: 18px !important;
          right: 2px !important;
          background: transparent !important;
          border: none !important;
          color: var(--color-ink-subtle, #64748b) !important;
          opacity: 0.5 !important;
          transition: opacity 0.2s, color 0.2s !important;
        }
        .sales-rep-daily-compact [data-r] .relative button:hover {
          opacity: 1 !important;
          color: var(--color-primary, #38bdf8) !important;
          background: transparent !important;
        }
      `}</style>

      {/* ── Single Unified Card Container ── */}
      <div className="bg-card rounded-2xl shadow-sm border border-line overflow-hidden min-h-[calc(100vh-140px)] flex flex-col">

        {/* ── 1. Page Header (Standard Sunsea Alignment: Title Left, BackButton Right) ── */}
        <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-b border-line">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-ink">
                Daily Route & Collection Sheet
              </h2>
              {currentRep && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-accent/10 text-accent font-semibold border border-accent/20">
                  {currentRep.repCode}
                </span>
              )}
            </div>
            <p className="text-[11px] text-ink-muted">
              Log daily customer visits, collections, payment modes, and promised follow-up dates
            </p>
          </div>
          <BackButton text="Back to List" onClick={() => navigate("/sales-reps")} />
        </div>

        {/* ── 2. Top Controls Toolbar: Rep Switcher, Reusable DatePickerCalendar, Reminders & Save ── */}
        <div className="px-5 py-2.5 border-b border-line bg-card-2/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Left Controls: Rep Selector & Date Switcher */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Sales Rep Selector */}
            <div className="w-56">
              <SelectInput
                name="selectedRepId"
                value={selectedRepId}
                onChange={(e) => setSelectedRepId(e.target.value)}
                options={repOptions}
                defaultOptionLabel="Select Sales Rep"
                noMargin
                disabled={loadingReps}
              />
            </div>

            {/* Reusable Date Navigation Toolbar */}
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-lg border border-line bg-card p-0.5 shadow-xs">
                <button
                  type="button"
                  onClick={handlePrevDay}
                  title="Previous Day"
                  className="p-1.5 text-ink-muted hover:text-ink hover:bg-card-2 rounded transition-colors"
                >
                  <FaChevronLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={handleToday}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors ${
                    isToday
                      ? "bg-accent text-white"
                      : "text-ink-muted hover:text-ink hover:bg-card-2"
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={handleNextDay}
                  title="Next Day"
                  className="p-1.5 text-ink-muted hover:text-ink hover:bg-card-2 rounded transition-colors"
                >
                  <FaChevronRight className="w-3 h-3" />
                </button>
              </div>

              {/* Reusable DatePickerCalendar Component */}
              <div className="w-36">
                <DatePickerCalendar
                  name="currentDate"
                  value={currentDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Right Controls: Handover, Rep Ledger & Reminders */}
          <div className="flex items-center gap-2.5">
            {currentRep && canEdit && (
              <CustomButton
                text="Transfer Cash"
                icon={FaMoneyBillWave}
                variant="secondary"
                size="sm"
                onClick={() => setShowHandoverModal(true)}
              />
            )}

            {currentRep && (
              <CustomButton
                text="Rep Ledger"
                icon={FaBook}
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (currentRep.ledgerId) {
                    navigate(`/accounts/ledger-statement?fmt=std&mode=one&acc=${currentRep.ledgerId}`);
                  } else {
                    navigate(`/accounts/ledger-statement?fmt=std&mode=group&grp=Sales%20Representatives`);
                  }
                }}
              />
            )}

            {canViewReminders && (
              <CustomButton
                text={repRemindersCount > 0 ? `Reminders (${repRemindersCount})` : "Reminders"}
                icon={FaBell}
                variant="secondary"
                size="sm"
                onClick={handleOpenReminders}
              />
            )}
          </div>
        </div>

        {/* ── 3. Table Section with BusyItemsTable (Arrow-key driven navigation) ── */}
        <div className="p-5 space-y-2.5 flex-1 flex flex-col min-h-0">
          {/* Section Sub-Header */}
          <div className="flex items-center justify-between pb-1 border-b border-line shrink-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-ink uppercase tracking-wide">
                Route Entries ({entries.filter((e) => e.customerId).length})
              </h3>
              {currentRep && (
                <span className="text-xs text-ink-muted">
                  • Assigned to{" "}
                  <strong className="text-ink">{currentRep.employee?.fullName}</strong> (
                  {currentRep.repCode})
                </span>
              )}
            </div>
          </div>

          {/* BusyItemsTable Component */}
          {loadingEntries || loadingCustomers ? (
            <div className="py-12 flex justify-center">
              <CommonLoader text="Loading daily route entries..." />
            </div>
          ) : entries.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-16 text-center border border-dashed border-line rounded-xl bg-card/40">
              <p className="text-sm font-medium text-ink-muted">
                No route entries logged for this date.
              </p>
              {!canCreate && (
                <p className="text-xs text-ink-subtle mt-1">
                  You have read-only access (ADD permission is required to create new entries).
                </p>
              )}
            </div>
          ) : (
            <div className="flex-1 min-h-0">
              <BusyItemsTable<DailyEntryDraft>
                columns={routeColumns}
                rows={entries}
                onChange={canCreate || canEdit ? (newRows) => setEntries(newRows) : undefined}
                emptyRow={canCreate ? EMPTY_ROW : undefined}
                onAdd={canCreate ? handleAddRow : undefined}
                onRemove={canDelete ? handleRemoveRow : undefined}
                editable={canCreate || canEdit}
                visibleRows={8}
                rowHeight={40}
                showTotals={[
                  {
                    colKey: "collectedAmount",
                    value: `₹${totalCollectedAmount.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}`,
                  },
                ]}
              />
            </div>
          )}
        </div>

        {/* ── 4. Card Footer (Responsive & Theme Adaptive) ── */}
        <div className="px-5 py-3 border-t border-line bg-card-2/60 flex flex-wrap items-center justify-between gap-4 shrink-0">
          {/* Left Counts */}
          <div className="flex items-center gap-3 text-xs text-ink-muted">
            <span className="flex items-center gap-1.5">
              <span>Total Entries:</span>
              <strong className="text-ink font-mono font-bold">{entries.length}</strong>
            </span>
            <span className="text-line-soft">•</span>
            <span className="flex items-center gap-1.5">
              <span>Logged Visits:</span>
              <strong className="text-accent font-mono font-bold">{activeVisitsCount}</strong>
            </span>
          </div>

          {/* Right Breakdown Metrics & Save */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {/* Unified Breakdown Segment Bar */}
            <div className="flex flex-wrap items-center rounded-xl border border-line bg-card px-3 py-1.5 shadow-2xs divide-x divide-line">
              {/* 1. Cash */}
              <div className="flex items-center gap-2 pr-3.5 py-0.5">
                <div className="flex items-center justify-center w-6 h-6 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                  <FaWallet className="w-3 h-3" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold text-ink-subtle tracking-tight leading-tight">
                    Cash
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 leading-tight">
                    ₹{cashAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* 2. UPI */}
              <div className="flex items-center gap-2 px-3.5 py-0.5">
                <div className="flex items-center justify-center w-6 h-6 rounded-md bg-sky-500/15 text-sky-600 dark:text-sky-400 shrink-0">
                  <FaQrcode className="w-3 h-3" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold text-ink-subtle tracking-tight leading-tight flex items-center gap-1">
                    <span>UPI</span>
                    <span className="font-mono text-[9px] px-1 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
                      {upiStats.count}
                    </span>
                  </span>
                  <span className="font-mono text-xs font-bold text-sky-700 dark:text-sky-400 leading-tight">
                    ₹{upiAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* 3. Cheque (Not added to Customer Ledger) */}
              <div className="flex items-center gap-2 px-3.5 py-0.5" title="Cheque amounts are tracked here and do not update the Customer Ledger">
                <div className="flex items-center justify-center w-6 h-6 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                  <FaMoneyCheckAlt className="w-3 h-3" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold text-ink-subtle tracking-tight leading-tight flex items-center gap-1">
                    <span>Cheque</span>
                    <span className="font-mono text-[9px] px-1 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                      {chequeStats.count}
                    </span>
                  </span>
                  <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-400 leading-tight">
                    ₹{chequeAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* 4. Day Total */}
              <div className="flex items-center gap-2 pl-3.5 pr-1 py-0.5">
                <div className="flex flex-col text-right">
                  <span className="text-[10px] uppercase font-extrabold text-accent tracking-tight leading-tight">
                    Day Total
                  </span>
                  <span className="font-mono text-sm font-black text-ink leading-tight">
                    ₹{totalCollectedAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {(canCreate || canEdit) && (
              <CustomButton
                text={isSubmitting ? "Saving..." : "Save Sheet"}
                icon={FaCheck}
                onClick={handleSaveSheet}
                disabled={isSubmitting || !selectedRepId || entries.length === 0}
              />
            )}
          </div>
        </div>
      </div>

      {/* Delete Server Entry Confirmation Modal */}
      <CommonConfirmModal
        isOpen={deleteConfirmIndex !== null}
        onClose={() => setDeleteConfirmIndex(null)}
        onCancel={() => setDeleteConfirmIndex(null)}
        onConfirm={confirmDeleteServerEntry}
        title="Delete Visit Entry"
        message="Are you sure you want to delete this recorded visit entry from the server?"
        confirmText="Delete"
        cancelText="Cancel"
        confirmVariant="danger"
        isDangerous={true}
      />

      {/* Cash Handover / Settlement Modal */}
      <SalesRepHandoverModal
        show={showHandoverModal}
        salesRep={currentRep || null}
        onClose={() => setShowHandoverModal(false)}
        onSuccess={() => {
          loadDailyEntries();
        }}
      />

      {/* Cheque Photo Preview Modal */}
      <CommonModal
        show={Boolean(previewPhotoUrl)}
        onHide={() => setPreviewPhotoUrl(null)}
        title="Cheque Photo"
        maxWidth="3xl"
        footer={
          <CustomButton
            type="button"
            variant="secondary"
            size="sm"
            text="Close"
            onClick={() => setPreviewPhotoUrl(null)}
          />
        }
      >
        {previewPhotoUrl && (
          <div className="flex items-center justify-center max-h-[70vh] overflow-auto rounded-xl bg-black/15 p-2">
            <img
              src={previewPhotoUrl}
              alt="Cheque Photo"
              className="max-h-[66vh] w-auto object-contain rounded-lg"
            />
          </div>
        )}
      </CommonModal>
    </div>
  );
};

export default SalesRepDailyLogPage;
