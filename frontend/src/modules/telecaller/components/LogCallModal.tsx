import React, { useState, useEffect } from "react";
import { toast } from "react-toastify";
import { FaPhoneAlt, FaCalendarPlus } from "react-icons/fa";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import CustomButton from "../../../components/ui/Button/Button";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import TextInput from "../../../components/form/TextInput/TextInput";
import { telecallerService } from "../../../services/telecallerService";
import {
  CALL_STATUS_OPTIONS,
  CALL_PURPOSE_OPTIONS,
  type TelecallerCallStatus,
  type TelecallerCallLog,
} from "../../../types/telecaller.types";

interface LogCallModalProps {
  show: boolean;
  customer: { id: string; customerCode?: string; firmName?: string; displayName?: string | null; mobile?: any } | null;
  customersList?: { id: string; customerCode?: string; firmName?: string; displayName?: string | null; mobile?: any }[];
  telecallerId?: string;
  followUpIdToResolve?: string | null;
  editingCall?: TelecallerCallLog | null;
  onClose: () => void;
  onSuccess: () => void;
}

function getLocalDateTimeInputValue(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const LogCallModal: React.FC<LogCallModalProps> = ({
  show,
  customer,
  customersList = [],
  telecallerId,
  followUpIdToResolve,
  editingCall,
  onClose,
  onSuccess,
}) => {
  const [allCustomersList, setAllCustomersList] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(customer?.id || "");
  const [calledAt, setCalledAt] = useState<string>(getLocalDateTimeInputValue());
  const [callStatus, setCallStatus] = useState<TelecallerCallStatus>("ANSWERED");
  const [callPurpose, setCallPurpose] = useState<string>("Payment Follow-up");
  const [callOutcome, setCallOutcome] = useState<string>("");
  const [callNotes, setCallNotes] = useState<string>("");
  const [scheduleFollowUp, setScheduleFollowUp] = useState<boolean>(false);
  const [followUpAt, setFollowUpAt] = useState<string>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(10, 0, 0, 0);
    return getLocalDateTimeInputValue(tomorrow);
  });
  const [followUpNotes, setFollowUpNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!show) return;
    setSelectedCustomerId(customer?.id || "");
    if (!customer && !editingCall) {
      telecallerService
        .getMyCustomers({ telecallerId })
        .then((res) => setAllCustomersList(res.map((r) => r.customer)))
        .catch(() => setAllCustomersList(customersList));
    }
    if (editingCall) {
      setCalledAt(getLocalDateTimeInputValue(new Date(editingCall.calledAt)));
      setCallStatus(editingCall.callStatus);
      setCallPurpose(editingCall.callPurpose || "Payment Follow-up");
      setCallOutcome(editingCall.callOutcome || "");
      setCallNotes(editingCall.callNotes || "");
      setScheduleFollowUp(false);
    } else {
      setCalledAt(getLocalDateTimeInputValue());
      setCallStatus("ANSWERED");
      setCallPurpose("Payment Follow-up");
      setCallOutcome("");
      setCallNotes("");
      setScheduleFollowUp(false);
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(10, 0, 0, 0);
      setFollowUpAt(getLocalDateTimeInputValue(tomorrow));
      setFollowUpNotes("");
    }
  }, [show, editingCall]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCustomerId = customer?.id || selectedCustomerId;
    if (!targetCustomerId && !editingCall) {
      toast.error("Please select a customer");
      return;
    }
    if (!callPurpose.trim()) {
      toast.error("Please enter the call purpose");
      return;
    }

    setSubmitting(true);
    try {
      if (editingCall) {
        await telecallerService.updateCall(editingCall.id, {
          callStatus,
          callPurpose: callPurpose.trim(),
          callOutcome: callOutcome.trim() || undefined,
          callNotes: callNotes.trim() || undefined,
        });
        toast.success("Call log updated");
      } else if (targetCustomerId) {
        await telecallerService.createCall({
          customerId: targetCustomerId,
          telecallerId,
          calledAt: new Date(calledAt).toISOString(),
          callStatus,
          callPurpose: callPurpose.trim(),
          callOutcome: callOutcome.trim() || undefined,
          callNotes: callNotes.trim() || undefined,
          followUpIdToResolve: followUpIdToResolve || null,
          scheduleFollowUp: scheduleFollowUp
            ? {
                scheduledAt: new Date(followUpAt).toISOString(),
                notes: followUpNotes.trim() || callNotes.trim() || undefined,
              }
            : null,
        });
        toast.success(
          scheduleFollowUp ? "Call logged & follow-up scheduled" : "Call logged successfully"
        );
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to save call log");
    } finally {
      setSubmitting(false);
    }
  };

  const custName =
    customer?.displayName ||
    customer?.firmName ||
    editingCall?.customer?.displayName ||
    editingCall?.customer?.firmName ||
    "Customer";

  return (
    <CommonModal
      show={show}
      onHide={onClose}
      title={
        <div className="flex items-center gap-2">
          <FaPhoneAlt className="text-accent" />
          <span>{editingCall ? "Edit Call Log" : "Log Customer Call"}</span>
        </div>
      }
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {customer || editingCall ? (
          <div className="rounded-xl border border-line bg-card-2 p-3 text-sm">
            <span className="font-semibold text-ink">{custName}</span>
            {(customer?.customerCode || editingCall?.customer?.customerCode) && (
              <span className="ml-2 text-xs text-ink-subtle">
                ({customer?.customerCode || editingCall?.customer?.customerCode})
              </span>
            )}
          </div>
        ) : (
          <SelectInput
            label="Customer *"
            name="customerId"
            searchable
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            options={[
              { value: "", label: "Select Customer..." },
              ...((allCustomersList.length > 0 ? allCustomersList : customersList)).map((c) => ({
                value: c.id,
                label: `${c.displayName || c.firmName} (${c.customerCode || ""})`,
              })),
            ]}
          />
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {!editingCall && (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                Call Date & Time *
              </label>
              <input
                type="datetime-local"
                value={calledAt}
                onChange={(e) => setCalledAt(e.target.value)}
                required
                className="w-full rounded-lg border border-line bg-card-2 px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>
          )}

          <div>
            <SelectInput
              label="Call Status *"
              name="callStatus"
              value={callStatus}
              onChange={(e) => setCallStatus(e.target.value as TelecallerCallStatus)}
              options={CALL_STATUS_OPTIONS}
            />
          </div>

          <div>
            <SelectInput
              label="Call Purpose *"
              name="callPurpose"
              value={callPurpose}
              onChange={(e) => setCallPurpose(e.target.value)}
              options={CALL_PURPOSE_OPTIONS}
            />
          </div>

          <div>
            <TextInput
              label="Call Outcome"
              name="callOutcome"
              value={callOutcome}
              onChange={(e) => setCallOutcome(e.target.value)}
              placeholder="e.g. Promised payment, Callback requested, Order confirmed"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-subtle">
            Call Notes / Conversation Summary
          </label>
          <textarea
            rows={3}
            value={callNotes}
            onChange={(e) => setCallNotes(e.target.value)}
            placeholder="Describe the conversation and customer response..."
            className="w-full rounded-lg border border-line bg-card-2 px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>

        {!editingCall && (
          <div className="rounded-xl border border-line bg-card-2/50 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
              <input
                type="checkbox"
                checked={scheduleFollowUp}
                onChange={(e) => setScheduleFollowUp(e.target.checked)}
                className="h-4 w-4 rounded border-line text-accent"
              />
              <FaCalendarPlus className="text-accent" />
              <span>Schedule Follow-up Callback Reminder</span>
            </label>

            {scheduleFollowUp && (
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                    Follow-up Date & Time *
                  </label>
                  <input
                    type="datetime-local"
                    value={followUpAt}
                    onChange={(e) => setFollowUpAt(e.target.value)}
                    required={scheduleFollowUp}
                    className="w-full rounded-lg border border-line bg-card-2 px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <TextInput
                    label="Follow-up Notes"
                    name="followUpNotes"
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    placeholder="Callback topic or reminder note..."
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <CustomButton
            type="button"
            variant="secondary"
            text="Cancel"
            onClick={onClose}
            disabled={submitting}
          />
          <CustomButton
            type="submit"
            variant="primary"
            text={submitting ? "Saving..." : editingCall ? "Update Call Log" : "Save Call Log"}
            disabled={submitting}
          />
        </div>
      </form>
    </CommonModal>
  );
};

export default LogCallModal;
