import React, { useState, useEffect, useCallback } from "react";
import { toast } from "react-toastify";
import { ArrowRightLeft, Wallet, CheckCircle2, AlertCircle } from "lucide-react";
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
}

const PAYMENT_MODE_OPTIONS = [
  { label: "UPI", value: "UPI" },
  { label: "Cash Handover", value: "Cash Handover" },
  { label: "Bank Transfer (IMPS/NEFT)", value: "Bank Transfer (IMPS/NEFT)" },
  { label: "Cheque", value: "Cheque" },
  { label: "Other", value: "Other" },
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
  const [transferredTo, setTransferredTo] = useState("Sunsea Main Account");
  const [paymentMode, setPaymentMode] = useState("UPI");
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
      setTransferredTo("Sunsea Main Account");
      setPaymentMode("UPI");
      setNarration("");
      loadBalance();
    } else {
      setBalanceData(null);
    }
  }, [show, repId, loadBalance]);

  const inHandBalance = balanceData?.inHandBalance ?? 0;
  const isZeroBalance = inHandBalance <= 0;

  const numTransfer = parseFloat(amount) || 0;
  const numExpense = parseFloat(expenseAmount) || 0;
  const totalDeduction = numTransfer + numExpense;
  const remainingInHand = Math.max(0, inHandBalance - totalDeduction);

  const handleSubmit = useCallback(async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!repId) return;

    if (isZeroBalance) {
      toast.error("Cannot transfer. Current in-hand cash balance is ₹0.00");
      return;
    }

    if (totalDeduction <= 0) {
      toast.error("Please enter either a Transfer Amount or a Route Expense Amount greater than 0");
      return;
    }

    if (totalDeduction > inHandBalance) {
      toast.error(
        `Total deduction (₹${totalDeduction.toLocaleString("en-IN", { minimumFractionDigits: 2 })}) exceeds available in-hand cash balance (₹${inHandBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })})`
      );
      return;
    }

    if (numTransfer > 0 && !transferredTo.trim()) {
      toast.error("Please enter recipient / target account for cash transfer");
      return;
    }

    setSubmitting(true);
    try {
      const response = await salesRepService.recordHandover(repId, {
        amount: numTransfer > 0 ? numTransfer : undefined,
        expenseAmount: numExpense > 0 ? numExpense : undefined,
        date,
        transferredTo: numTransfer > 0 ? transferredTo.trim() : undefined,
        paymentMode: numTransfer > 0 ? paymentMode : undefined,
        referenceNo: null,
        remarks: narration.trim() || null,
        expenseRemarks: numExpense > 0 && narration.trim() ? narration.trim() : null,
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
  }, [repId, isZeroBalance, totalDeduction, inHandBalance, numTransfer, numExpense, transferredTo, date, paymentMode, narration, onSuccess, onClose]);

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
        <div className="bg-card-2 border border-line rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-card text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-lg border border-line shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Current In-Hand Cash Balance
                </p>
                <h3 className="text-2xl font-black tracking-tight text-ink font-mono mt-0.5">
                  {loadingBalance ? (
                    <span className="text-sm font-normal text-ink-subtle">Loading...</span>
                  ) : (
                    `₹${inHandBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`
                  )}
                </h3>
              </div>
            </div>

            {totalDeduction > 0 && (
              <div className="text-right border-l border-line-soft pl-4">
                <span className="text-[11px] text-ink-subtle block">Remaining In-Hand</span>
                <span className={`text-base font-bold font-mono ${remainingInHand > 0 ? "text-ink" : "text-emerald-600 dark:text-emerald-400"}`}>
                  ₹{remainingInHand.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Warning if balance is 0 */}
        {!loadingBalance && isZeroBalance && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Current in-hand cash balance is <strong>₹0.00</strong>. There is no cash in hand to transfer or deduct.</span>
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
              label="Transfer Amount (₹)"
              name="amount"
              type="number"
              step="0.01"
              max={inHandBalance > 0 ? inHandBalance : undefined}
              placeholder={isZeroBalance ? "0.00" : `e.g. 1000`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={isZeroBalance}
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
              disabled={isZeroBalance || numTransfer <= 0}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            {/* Payment Mode */}
            <SelectInput
              label="Payment / Transfer Mode"
              name="paymentMode"
              value={paymentMode}
              options={PAYMENT_MODE_OPTIONS}
              onChange={(e) => setPaymentMode(e.target.value)}
              noMargin
              disabled={isZeroBalance || numTransfer <= 0}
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
        </form>
      </div>
    </CommonModal>
  );
};

export default SalesRepHandoverModal;
