import React, { useEffect, useState } from "react";
import { FaHistory, FaPhoneAlt, FaCalendarAlt } from "react-icons/fa";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import CustomButton from "../../../components/ui/Button/Button";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import CommonLoader from "../../../components/ui/Loader/CommonLoader";
import RecordAuditInfo from "../../../components/ui/RecordAuditInfo/RecordAuditInfo";
import { telecallerService } from "../../../services/telecallerService";
import { formatDate } from "../../../utils/dateUtils";
import type { TelecallerCallLog, TelecallerFollowUp } from "../../../types/telecaller.types";

interface CallHistoryTimelineModalProps {
  show: boolean;
  customerId: string | null;
  telecallerId?: string;
  onClose: () => void;
  onLogCallClick?: (customer: any) => void;
}

export const CallHistoryTimelineModal: React.FC<CallHistoryTimelineModalProps> = ({
  show,
  customerId,
  telecallerId,
  onClose,
  onLogCallClick,
}) => {
  const [loading, setLoading] = useState(false);
  const [customer, setCustomer] = useState<any>(null);
  const [calls, setCalls] = useState<TelecallerCallLog[]>([]);
  const [followUps, setFollowUps] = useState<TelecallerFollowUp[]>([]);

  useEffect(() => {
    if (!show || !customerId) return;
    setLoading(true);
    telecallerService
      .getCustomerHistory(customerId, telecallerId)
      .then((res) => {
        setCustomer(res.customer);
        setCalls(res.calls || []);
        setFollowUps(res.followUps || []);
      })
      .catch(() => {
        setCalls([]);
        setFollowUps([]);
      })
      .finally(() => setLoading(false));
  }, [show, customerId, telecallerId]);

  const formatTime = (dt: string) =>
    new Date(dt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <CommonModal
      show={show}
      onHide={onClose}
      title={
        <div className="flex items-center gap-2">
          <FaHistory className="text-accent" />
          <span>Customer Call & Follow-up History</span>
        </div>
      }
      maxWidth="xl"
    >
      {loading ? (
        <div className="py-12">
          <CommonLoader />
        </div>
      ) : (
        <div className="space-y-4">
          {customer && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card-2 p-3">
              <div>
                <div className="font-semibold text-ink">
                  {customer.displayName || customer.firmName}
                  <span className="ml-2 text-xs text-ink-subtle">({customer.customerCode})</span>
                </div>
                {customer.email && <div className="text-xs text-ink-subtle">{customer.email}</div>}
              </div>
              {onLogCallClick && (
                <CustomButton
                  variant="primary"
                  size="sm"
                  icon={FaPhoneAlt}
                  text="Log New Call"
                  onClick={() => {
                    onClose();
                    onLogCallClick(customer);
                  }}
                />
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="space-y-3 lg:col-span-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-ink-subtle">
                Call Interactions ({calls.length})
              </h4>
              {calls.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-ink-subtle">
                  No calls recorded yet for this customer.
                </div>
              ) : (
                <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                  {calls.map((c) => (
                    <div key={c.id} className="rounded-xl border border-line bg-card-2 p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={c.callStatus.replace(/_/g, " ")} />
                          <span className="font-semibold text-ink">{c.callPurpose}</span>
                        </div>
                        <span className="text-xs text-ink-subtle">
                          {formatDate(c.calledAt)} at {formatTime(c.calledAt)}
                        </span>
                      </div>
                      {c.callOutcome && (
                        <div className="mt-1.5 text-xs font-medium text-ink">
                          Outcome: {c.callOutcome}
                        </div>
                      )}
                      {c.callNotes && (
                        <p className="mt-1 whitespace-pre-wrap text-xs text-ink-subtle">{c.callNotes}</p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-subtle">
                        <span>
                          Telecaller: {c.telecaller?.employee?.fullName || c.telecaller?.telecallerCode || "—"}
                        </span>
                        <RecordAuditInfo
                          auditData={{
                            createdBy: (c as any).createdByName || c.createdBy || undefined,
                            createdAt: c.createdAt,
                            editHistory: c.editHistory,
                          }}
                          title={`Call Log (${c.callPurpose})`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-ink-subtle">
                Follow-ups ({followUps.length})
              </h4>
              {followUps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-ink-subtle">
                  No follow-ups scheduled.
                </div>
              ) : (
                <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                  {followUps.map((f) => {
                    const isOverdue = f.status === "PENDING" && new Date(f.scheduledAt) < new Date();
                    return (
                      <div key={f.id} className="rounded-xl border border-line bg-card-2 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1 font-semibold text-ink">
                            <FaCalendarAlt className="text-accent" />
                            {formatDate(f.scheduledAt)} {formatTime(f.scheduledAt)}
                          </span>
                          <StatusBadge status={isOverdue ? "OVERDUE" : f.status} />
                        </div>
                        {f.notes && <p className="mt-1 text-ink-subtle">{f.notes}</p>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <CustomButton variant="secondary" text="Close" onClick={onClose} />
          </div>
        </div>
      )}
    </CommonModal>
  );
};

export default CallHistoryTimelineModal;
