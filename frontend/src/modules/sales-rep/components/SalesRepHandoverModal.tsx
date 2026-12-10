import React, { useState, useEffect, useCallback } from "react";
import { toast } from "react-toastify";
import { ArrowRightLeft, Wallet, CheckCircle2, AlertCircle } from "lucide-react";
import { getImageUrl } from "../../../utils/ImageUrls";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import CustomButton from "../../../components/ui/Button/Button";
import TextInput from "../../../components/form/TextInput/TextInput";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import { salesRepService } from "../../../services/salesRepService";
import type { SalesRep } from "../../../types/salesRep.types";

interface SalesRepHandoverModalProps {
  show: boolean;
  salesRep: SalesRep | null;
  onClose: () => void;
  onSuccess?: () => void;
}

interface PendingChequeItem {
  id: string;
  entryDate: string;
  customerName: string;
  customerCode: string;
  collectedAmount: number;
  referenceNo?: string | null;
  chequePhotoUrl?: string | null;
}

interface InHandBalanceData {
  salesRep: {
    id: string;
    repCode: string;
    fullName: string;
    empCode: string;
    ledgerId: number;
  };
  totalCollected: number;
  totalHandedOver: number;
  inHandBalance: number;
  cashAmount?: number;
  cashCount?: number;
  upiAmount?: number;
  upiCount?: number;
  chequeAmount?: number;
  chequeCount?: number;
  pendingCheques?: PendingChequeItem[];
}

const PAYMENT_MODE_OPTIONS = [
  { label: "UPI", value: "UPI" },
  { label: "Cash Handover", value: "Cash Handover" },
  { label: "Cheque", value: "Cheque" },
];

export const SalesRepHandoverModal: React.FC<SalesRepHandoverModalProps> = ({
  show,
  salesRep,
  onClose,
  onSuccess,
}) => {
  const [balanceData, setBalanceData] = useState<InHandBalanceData | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [amount, setAmount] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [transferredTo, setTransferredTo] = useState("");
  const [paymentMode, setPaymentMode] = useState("UPI");
  const [referenceNo, setReferenceNo] = useState("");
  const [selectedChequeIds, setSelectedChequeIds] = useState<string[]>([]);
  const [narration, setNarration] = useState("");

  const repId = salesRep?.id;

  const loadBalance = useCallback(async () => {
    if (!repId) return;
    setLoadingBalance(true);
    try {
      const data = await salesRepService.fetchInHandBalance(repId);
      setBalanceData(data);
    } catch {
      toast.error("Failed to load live in-hand balance");
    } finally {
      setLoadingBalance(false);
    }
  }, [repId]);

  useEffect(() => {
    if (show && repId) {
      setDate(new Date().toISOString().split("T")[0]);
      setAmount("");
      setExpenseAmount("");
      setTransferredTo("");
      setPaymentMode("UPI");
      setReferenceNo("");
      setSelectedChequeIds([]);
      setNarration("");
      loadBalance();
    } else {
      setBalanceData(null);
    }
  }, [show, repId, loadBalance]);

  const inHandBalance = balanceData?.inHandBalance ?? 0;
  const pendingCheques = balanceData?.pendingCheques ?? [];
  const hasPendingCheques = pendingCheques.length > 0;
  const isZeroBalance = inHandBalance <= 0 && !hasPendingCheques;
  const isChequeMode = paymentMode === "Cheque";

  const selectedChequesTotal = pendingCheques
    .filter((c) => selectedChequeIds.includes(c.id))
    .reduce((sum, c) => sum + Number(c.collectedAmount || 0), 0);

  const numTransfer = isChequeMode ? selectedChequesTotal : parseFloat(amount) || 0;
  const numExpense = parseFloat(expenseAmount) || 0;
  const totalCashUpiDeduction = (isChequeMode ? 0 : numTransfer) + numExpense;
  const totalDeduction = numTransfer + numExpense;
  const remainingInHand = Math.max(0, inHandBalance - totalCashUpiDeduction);

  const handleToggleCheque = (cheque: PendingChequeItem) => {
    setSelectedChequeIds((prev) => {
      const next = prev.includes(cheque.id)
        ? prev.filter((id) => id !== cheque.id)
        : [...prev, cheque.id];
      const refs = pendingCheques
        .filter((c) => next.includes(c.id) && c.referenceNo)
        .map((c) => c.referenceNo!.trim());
      setReferenceNo(refs.join(", "));
      return next;
    });
  };

  const handleSubmit = useCallback(async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!repId) return;

    if (isZeroBalance) {
      toast.error("Cannot transfer. Both transferable (Cash + UPI) balance and pending cheques are ₹0.00");
      return;
    }

    if (isChequeMode) {
      if (selectedChequeIds.length === 0 && numExpense <= 0) {
        toast.error("Please select at least one Pending Cheque to hand over");
        return;
      }
      if (selectedChequeIds.length > 0 && !transferredTo.trim()) {
        toast.error("Please enter recipient / target account for cheque handover");
        return;
      }
    } else {
      if (totalCashUpiDeduction <= 0) {
        toast.error("Please enter either a Transfer Amount or a Route Expense Amount greater than 0");
        return;
      }
    }

    if (totalCashUpiDeduction > inHandBalance) {
      toast.error(
        `Total Cash+UPI deduction (₹${totalCashUpiDeduction.toLocaleString("en-IN", { minimumFractionDigits: 2 })}) exceeds available transferable (Cash + UPI) balance (₹${inHandBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })})`
      );
      return;
    }

    if (numTransfer > 0 && !transferredTo.trim()) {
      toast.error("Please enter recipient / target account for transfer");
      return;
    }

    if (!paymentMode) {
      toast.error("Please select a Payment / Transfer Mode");
      return;
    }

    setSubmitting(true);
    try {
      const response = await salesRepService.recordHandover(repId, {
        amount: !isChequeMode && numTransfer > 0 ? numTransfer : undefined,
        expenseAmount: numExpense > 0 ? numExpense : undefined,
        date,
        transferredTo: transferredTo.trim() || undefined,
        paymentMode,
        referenceNo: referenceNo.trim() || null,
        remarks: narration.trim() || null,
        expenseRemarks: numExpense > 0 && narration.trim() ? narration.trim() : null,
        chequeEntryIds: isChequeMode ? selectedChequeIds : undefined,
      });

      toast.success(response.message || "Recorded successfully!");
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || "Failed to record transaction";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }, [repId, isZeroBalance, isChequeMode, selectedChequeIds, totalCashUpiDeduction, inHandBalance, numTransfer, numExpense, transferredTo, date, paymentMode, referenceNo, narration, onSuccess, onClose]);

  // Support F2 shortcut to submit Handover & Expenses
  useEffect(() => {
    if (!show) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        e.stopPropagation();
        handleSubmit();
      }
    };
    const handleSaveEvent = () => handleSubmit();

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("fkey-save", handleSaveEvent);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("fkey-save", handleSaveEvent);
    };
  }, [show, handleSubmit]);

  if (!show || !salesRep) return null;

  const repName = salesRep.employee?.fullName || salesRep.repCode || "Sales Rep";

  const modalTitle = (
    <div className="flex items-center gap-2 text-base font-bold text-ink">
      <ArrowRightLeft className="w-5 h-5 text-accent" />
      <span>Record Cash Handover & Expenses &mdash; {repName}</span>
      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-card-2 text-ink-muted font-semibold border border-line-soft">
        {salesRep.repCode}
      </span>
    </div>
  );

  const modalFooter = (
    <div className="flex flex-col sm:flex-row items-center justify-between w-full gap-3">
      <div className="text-xs text-ink-subtle flex items-center gap-1.5">
        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
        <span>Posts separate double-entry vouchers for Handover and Route Expenses.</span>
      </div>
      <div className="flex items-center gap-2 self-end sm:self-auto">
        <CustomButton
          type="button"
          variant="secondary"
          size="sm"
          text="Cancel"
          onClick={onClose}
          disabled={submitting}
        />
        <CustomButton
          type="button"
          variant="primary"
          size="sm"
          text={submitting ? "Processing..." : "Confirm & Save"}
          onClick={() => handleSubmit()}
          disabled={submitting || loadingBalance || isZeroBalance}
        />
      </div>
    </div>
  );

  return (
    <CommonModal
      show={show}
      onHide={onClose}
      title={modalTitle}
      footer={modalFooter}
      maxWidth="3xl"
    >
      <div className="space-y-4 p-1">
        {/* Top Summary Balance Card (Flat, Clean, No Gradients) */}
        <div className="bg-card-2 border border-line rounded-xl p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-card text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-lg border border-line shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Transferable Balance (Cash + UPI)
                </p>
                <h3 className="text-2xl font-black tracking-tight text-ink font-mono mt-0.5">
                  {loadingBalance ? (
                    <span className="text-sm font-normal text-ink-subtle">Loading...</span>
                  ) : (
                    `₹${inHandBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`
                  )}
                </h3>
                {!loadingBalance && balanceData && balanceData.totalHandedOver > 0 && (
                  <p className="text-[10px] text-ink-subtle mt-0.5 font-mono">
                    Ledger Collected ₹{balanceData.totalCollected.toLocaleString("en-IN", { minimumFractionDigits: 2 })} − Transferred/Exp ₹{balanceData.totalHandedOver.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </p>
                )}
              </div>
            </div>

            {totalDeduction > 0 && (
              <div className="text-right border-l border-line-soft pl-4">
                <span className="text-[11px] text-ink-subtle block">Remaining Balance</span>
                <span className={`text-base font-bold font-mono ${remainingInHand > 0 ? "text-ink" : "text-emerald-600 dark:text-emerald-400"}`}>
                  ₹{remainingInHand.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
            )}
          </div>

          {!loadingBalance && balanceData && (
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-line-soft">
              <div className="rounded-lg bg-card border border-line-soft px-3 py-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Cash Collected
                  </span>
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    {balanceData.cashCount ?? 0}
                  </span>
                </div>
                <span className="font-mono text-sm font-black text-ink">
                  ₹{Number(balanceData.cashAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="rounded-lg bg-card border border-line-soft px-3 py-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                    UPI Collected
                  </span>
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
                    {balanceData.upiCount ?? 0} {(balanceData.upiCount ?? 0) === 1 ? "entry" : "entries"}
                  </span>
                </div>
                <span className="font-mono text-sm font-black text-ink">
                  ₹{Number(balanceData.upiAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="rounded-lg bg-card border border-line-soft px-3 py-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Cheque (Pending)
                  </span>
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    {balanceData.chequeCount ?? 0} {(balanceData.chequeCount ?? 0) === 1 ? "chq" : "chqs"}
                  </span>
                </div>
                <span className="font-mono text-sm font-black text-ink">
                  ₹{Number(balanceData.chequeAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Warning if balance is 0 */}
        {!loadingBalance && isZeroBalance && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Current transferable (Cash + UPI) balance is <strong>₹0.00</strong>. There is no balance to transfer or deduct.</span>
          </div>
        )}

        {/* Transfer & Expense Form using Standard ERP Form Components */}
        <form onSubmit={handleSubmit} className="space-y-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            {/* Reusable DatePickerCalendar */}
            <div className="mb-[18px]">
              <DatePickerCalendar
                label="Date"
                name="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                disabled={isZeroBalance}
              />
            </div>

            {/* Transfer Amount */}
            <TextInput
              label={isChequeMode ? "Selected Cheque Total (₹)" : "Transfer Amount (₹)"}
              name="amount"
              type="number"
              step="0.01"
              max={!isChequeMode && inHandBalance > 0 ? inHandBalance : undefined}
              placeholder={isZeroBalance ? "0.00" : isChequeMode ? "Select cheque(s) below" : "e.g. 1000"}
              value={isChequeMode ? (selectedChequesTotal > 0 ? String(selectedChequesTotal) : "") : amount}
              onChange={(e) => {
                if (!isChequeMode) setAmount(e.target.value);
              }}
              required={numExpense <= 0}
              disabled={isZeroBalance || isChequeMode}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            {/* Route Expense Field */}
            <TextInput
              label="Route / Field Expense (₹)"
              name="expenseAmount"
              type="number"
              step="0.01"
              max={inHandBalance > 0 ? inHandBalance : undefined}
              placeholder="e.g. 500 (Petrol, Food, Toll...)"
              value={expenseAmount}
              onChange={(e) => setExpenseAmount(e.target.value)}
              disabled={isZeroBalance}
            />

            {/* Transferred To / Recipient */}
            <TextInput
              label="Transferred To / Recipient"
              name="transferredTo"
              placeholder="e.g. Sunsea Main Account, Office Admin..."
              value={transferredTo}
              onChange={(e) => setTransferredTo(e.target.value)}
              required
              disabled={isZeroBalance}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            {/* Payment Mode */}
            <SelectInput
              label="Payment / Transfer Mode"
              name="paymentMode"
              value={paymentMode}
              options={PAYMENT_MODE_OPTIONS}
              onChange={(e) => {
                const mode = e.target.value;
                setPaymentMode(mode);
                if (mode !== "Cheque") {
                  setSelectedChequeIds([]);
                  setReferenceNo("");
                }
              }}
              noMargin
              required
              disabled={isZeroBalance}
            />

            {/* Unified Narration / Remarks Field */}
            <TextInput
              label="Narration / Remarks / Notes"
              name="narration"
              placeholder="e.g. Google Pay UTR12345678, Petrol & Toll bill..."
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              disabled={isZeroBalance}
            />
          </div>

          {/* Pending Cheques Picker when Payment Mode is Cheque */}
          {isChequeMode && (
            <div className="pt-2 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                <TextInput
                  label="Cheque No / Reference No"
                  name="referenceNo"
                  placeholder="e.g. Chq #123456"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  disabled={isZeroBalance}
                />
              </div>

              <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Select Pending Cheque(s) to Hand Over ({pendingCheques.length})
                  </span>
                  {selectedChequeIds.length > 0 && (
                    <span className="text-xs font-mono font-bold text-ink">
                      Selected: ₹{selectedChequesTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </span>
                  )}
                </div>

                {pendingCheques.length === 0 ? (
                  <p className="text-xs text-ink-subtle py-2">
                    No pending cheques found for this Sales Rep.
                  </p>
                ) : (
                  <div className="max-h-40 overflow-y-auto divide-y divide-line-soft rounded-lg border border-line-soft bg-card">
                    {pendingCheques.map((chq) => {
                      const checked = selectedChequeIds.includes(chq.id);
                      return (
                        <label
                          key={chq.id}
                          className={`flex items-center justify-between gap-3 px-3 py-2 text-xs cursor-pointer transition-colors ${
                            checked ? "bg-amber-500/10" : "hover:bg-card-2/60"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleCheque(chq)}
                              className="rounded border-line accent-amber-500 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-ink truncate">
                                {chq.customerName}
                              </div>
                              <div className="text-[10px] font-mono text-ink-subtle flex items-center gap-2">
                                <span>{chq.entryDate}</span>
                                {chq.referenceNo && <span>• Chq: {chq.referenceNo}</span>}
                                {chq.chequePhotoUrl && (
                                  <a
                                    href={getImageUrl(chq.chequePhotoUrl)}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-amber-500 hover:underline font-sans font-semibold"
                                  >
                                    View Photo
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-bold text-amber-600 dark:text-amber-400 shrink-0">
                            ₹{Number(chq.collectedAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </form>
      </div>
    </CommonModal>
  );
};

export default SalesRepHandoverModal;
