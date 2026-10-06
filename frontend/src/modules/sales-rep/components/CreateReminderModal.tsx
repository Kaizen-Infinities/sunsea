import React, { useState, useEffect, useMemo } from "react";
import { toast } from "react-toastify";
import { FaCalendarPlus, FaUser, FaBuilding, FaPhoneAlt, FaMoneyBillWave } from "react-icons/fa";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import CustomButton from "../../../components/ui/Button/Button";
import AutocompleteInput, {
  type AutocompleteOption,
} from "../../../components/form/AutocompleteInput/AutocompleteInput";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import TextInput from "../../../components/form/TextInput/TextInput";
import { customerService } from "../../../services/customerService";
import { salesRepService } from "../../../services/salesRepService";
import type { SalesRep } from "../../../types/salesRep.types";

interface CreateReminderModalProps {
  show: boolean;
  salesReps: SalesRep[];
  initialRepId?: string;
  onClose: () => void;
  onSuccess: () => void;
}

function getTomorrowString(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const CreateReminderModal: React.FC<CreateReminderModalProps> = ({
  show,
  salesReps,
  initialRepId,
  onClose,
  onSuccess,
}) => {
  const [customers, setCustomers] = useState<any[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [promisedDate, setPromisedDate] = useState<string>(getTomorrowString());
  const [selectedRepId, setSelectedRepId] = useState<string>(
    initialRepId && initialRepId !== "all" ? initialRepId : ""
  );
  const [remarks, setRemarks] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync initialRepId if changed when modal opens
  useEffect(() => {
    if (show) {
      if (initialRepId && initialRepId !== "all") {
        setSelectedRepId(initialRepId);
      } else {
        setSelectedRepId("");
      }
      setPromisedDate(getTomorrowString());
      setSelectedCustomerId("");
      setRemarks("");
    }
  }, [show, initialRepId]);

  // Load all active customers when modal opens
  useEffect(() => {
    if (!show) return;
    let isMounted = true;
    setLoadingCustomers(true);
    customerService
      .fetchAll({ limit: 1000, status: "Active" })
      .then((res) => {
        if (isMounted) {
          setCustomers(res.customers || []);
        }
      })
      .catch(() => {
        if (isMounted) {
          toast.error("Failed to load customers list");
        }
      })
      .finally(() => {
        if (isMounted) setLoadingCustomers(false);
      });

    return () => {
      isMounted = false;
    };
  }, [show]);

  const customerOptions: AutocompleteOption[] = useMemo(() => {
    return customers.map((c) => ({
      value: String(c.id),
      label: `${c.firmName || c.displayName || "Customer"} (${c.customerCode || ""})`,
      selectedLabel: c.firmName || c.displayName || c.customerCode || "",
    }));
  }, [customers]);

  const selectedCustomer = useMemo(() => {
    if (!selectedCustomerId) return null;
    return customers.find((c) => String(c.id) === String(selectedCustomerId)) || null;
  }, [selectedCustomerId, customers]);

  const repOptions = useMemo(() => {
    const list = [
      { value: "", label: "-- None / Unassigned --" },
      ...salesReps.map((r) => ({
        value: r.id,
        label: `${r.employee?.fullName || r.repCode || "Sales Rep"} (${r.repCode})`,
      })),
    ];
    return list;
  }, [salesReps]);

  const handleCustomerChange = (val: string | number) => {
    const custId = String(val || "");
    setSelectedCustomerId(custId);
    if (!custId) {
      if (!initialRepId || initialRepId === "all") {
        setSelectedRepId("");
      }
      return;
    }

    const cust = customers.find((c) => String(c.id) === custId);
    if (cust) {
      const assignedRepId =
        cust.assignedSalesRepId ||
        cust.salesRepAllocations?.[0]?.salesRepId ||
        "";
      if (assignedRepId) {
        setSelectedRepId(assignedRepId);
      } else {
        setSelectedRepId("");
      }
    } else {
      setSelectedRepId("");
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedCustomerId) {
      toast.error("Please select a Customer for the reminder");
      return;
    }
    if (!promisedDate) {
      toast.error("Please select a Promised / Follow-up Date");
      return;
    }

    setIsSubmitting(true);
    try {
      await salesRepService.createReminder({
        customerId: selectedCustomerId,
        promisedDate,
        salesRepId: selectedRepId || null,
        remarks: remarks || null,
      });

      toast.success("Follow-up reminder created successfully");
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to create reminder");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Support F2 shortcut inside modal to save reminder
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
  }, [show, selectedCustomerId, promisedDate, selectedRepId, remarks]);

  return (
    <CommonModal
      show={show}
      onHide={onClose}
      title="Create Follow-up Reminder"
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Customer Search & Selection */}
        <div>
          <label className="block text-xs font-semibold text-ink mb-1">
            Customer <span className="text-rose-500">*</span>
          </label>
          <AutocompleteInput
            name="customerId"
            value={selectedCustomerId}
            onChange={handleCustomerChange}
            options={customerOptions}
            placeholder={loadingCustomers ? "Loading customers..." : "Search by customer name or code..."}
            disabled={loadingCustomers || isSubmitting}
          />
        </div>

        {/* Selected Customer Preview Card */}
        {selectedCustomer && (
          <div className="p-3 rounded-xl bg-card-2/60 border border-line flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-bold text-ink block">
                {selectedCustomer.firmName || selectedCustomer.displayName}
              </span>
              <span className="text-ink-muted text-[11px] font-mono">
                Code: {selectedCustomer.customerCode || "—"}
              </span>
            </div>

            <div className="flex items-center gap-4 text-right">
              {selectedCustomer.mobile && (
                <span className="text-ink-subtle text-xs">
                  {typeof selectedCustomer.mobile === "string"
                    ? selectedCustomer.mobile
                    : selectedCustomer.mobile?.[0]?.number || "—"}
                </span>
              )}
              <div>
                <span className="text-[10px] text-ink-subtle block uppercase font-bold">Outstanding</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                  ₹{Number(selectedCustomer.outstandingAmount || 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Date and Sales Rep Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Promised Date */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Promised / Follow-up Date <span className="text-rose-500">*</span>
            </label>
            <DatePickerCalendar
              name="promisedDate"
              value={promisedDate}
              onChange={(e) => setPromisedDate(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          {/* Sales Rep (Optional) */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Sales Representative <span className="text-ink-subtle font-normal">(Optional)</span>
            </label>
            <SelectInput
              name="selectedRepId"
              value={selectedRepId}
              onChange={(e) => setSelectedRepId(e.target.value)}
              options={repOptions}
              disabled={isSubmitting}
              noMargin
            />
            {selectedCustomer && (
              <div className="mt-1 text-[11px]">
                {selectedRepId ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    ✓ Assigned to: {salesReps.find((r) => r.id === selectedRepId)?.employee?.fullName || "Selected Rep"}
                  </span>
                ) : (
                  <span className="text-ink-subtle">
                    No sales rep assigned (Optional)
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Remarks / Follow-up Notes */}
        <div>
          <label className="block text-xs font-semibold text-ink mb-1">
            Follow-up Notes / Reason <span className="text-ink-subtle font-normal">(Optional)</span>
          </label>
          <TextInput
            name="remarks"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="e.g. Promised cheque on Friday, Payment follow-up, Route visit..."
            disabled={isSubmitting}
          />
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-line">
          <CustomButton
            text="Cancel"
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
          />
          <CustomButton
            type="submit"
            text={isSubmitting ? "Creating..." : "Create Reminder (F2)"}
            icon={FaCalendarPlus}
            disabled={isSubmitting || !selectedCustomerId || !promisedDate}
          />
        </div>
      </form>
    </CommonModal>
  );
};

export default CreateReminderModal;
