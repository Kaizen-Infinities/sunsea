import React, { useState, useEffect, useCallback } from "react";
import { toast } from "react-toastify";
import { FaUsers, FaPlus, FaTrash } from "react-icons/fa";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import CustomButton from "../../../components/ui/Button/Button";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import CommonLoader from "../../../components/ui/Loader/CommonLoader";
import { telecallerService } from "../../../services/telecallerService";
import type { Telecaller } from "../../../types/telecaller.types";

interface TelecallerCustomerAllocationModalProps {
  show: boolean;
  telecaller: Telecaller | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const TelecallerCustomerAllocationModal: React.FC<TelecallerCustomerAllocationModalProps> = ({
  show,
  telecaller,
  onClose,
  onSuccess,
}) => {
  const [tab, setTab] = useState<"allocated" | "available">("allocated");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [allocated, setAllocated] = useState<any[]>([]);
  const [available, setAvailable] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!telecaller?.id) return;
    setLoading(true);
    try {
      const [allocList, availList] = await Promise.all([
        telecallerService.getAllocatedCustomers(telecaller.id, search),
        telecallerService.getAvailableCustomers(telecaller.id, search),
      ]);
      setAllocated(allocList);
      setAvailable(availList);
      setSelectedIds(new Set());
    } catch {
      toast.error("Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, [telecaller?.id, search]);

  useEffect(() => {
    if (show) loadData();
  }, [show, loadData]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAllocate = async () => {
    if (!telecaller || selectedIds.size === 0) return;
    setSubmitting(true);
    try {
      await telecallerService.allocateCustomers(telecaller.id, Array.from(selectedIds));
      toast.success(`Assigned ${selectedIds.size} customer(s)`);
      await loadData();
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to assign customers");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async () => {
    if (!telecaller || selectedIds.size === 0) return;
    setSubmitting(true);
    try {
      await telecallerService.removeCustomers(telecaller.id, Array.from(selectedIds));
      toast.success(`Removed ${selectedIds.size} customer(s)`);
      await loadData();
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to remove customers");
    } finally {
      setSubmitting(false);
    }
  };

  const activeList = tab === "allocated" ? allocated : available;

  return (
    <CommonModal
      show={show}
      onHide={onClose}
      title={
        <div className="flex items-center gap-2">
          <FaUsers className="text-accent" />
          <span>
            Customer Allocation — {telecaller?.employee?.fullName || telecaller?.telecallerCode}
          </span>
        </div>
      }
      maxWidth="xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <CustomButton
              variant={tab === "allocated" ? "primary" : "secondary"}
              size="sm"
              text={`Assigned (${allocated.length})`}
              onClick={() => {
                setTab("allocated");
                setSelectedIds(new Set());
              }}
            />
            <CustomButton
              variant={tab === "available" ? "primary" : "secondary"}
              size="sm"
              text={`Available (${available.length})`}
              onClick={() => {
                setTab("available");
                setSelectedIds(new Set());
              }}
            />
          </div>

          <div className="w-64">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer..."
            />
          </div>
        </div>

        {loading ? (
          <div className="py-10">
            <CommonLoader />
          </div>
        ) : activeList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-ink-subtle">
            {tab === "allocated"
              ? "No customers assigned to this telecaller yet."
              : "No available customers found."}
          </div>
        ) : (
          <div className="max-h-80 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-card-2/40">
            {activeList.map((c) => {
              const cid = c.id;
              const checked = selectedIds.has(cid);
              return (
                <label
                  key={cid}
                  className="flex cursor-pointer items-center justify-between px-3 py-2.5 text-sm hover:bg-card-2"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleId(cid)}
                      className="h-4 w-4 rounded border-line text-accent"
                    />
                    <div>
                      <div className="font-medium text-ink">
                        {c.displayName || c.firmName}
                        <span className="ml-2 text-xs text-ink-subtle">({c.customerCode})</span>
                      </div>
                      {c.customerType?.name && (
                        <div className="text-xs text-ink-subtle">{c.customerType.name}</div>
                      )}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-ink-subtle">{selectedIds.size} selected</span>
          <div className="flex gap-2">
            <CustomButton variant="secondary" text="Close" onClick={onClose} />
            {tab === "available" ? (
              <CustomButton
                variant="primary"
                icon={FaPlus}
                text="Assign Selected"
                disabled={selectedIds.size === 0 || submitting}
                onClick={handleAllocate}
              />
            ) : (
              <CustomButton
                variant="danger"
                icon={FaTrash}
                text="Remove Selected"
                disabled={selectedIds.size === 0 || submitting}
                onClick={handleRemove}
              />
            )}
          </div>
        </div>
      </div>
    </CommonModal>
  );
};

export default TelecallerCustomerAllocationModal;
