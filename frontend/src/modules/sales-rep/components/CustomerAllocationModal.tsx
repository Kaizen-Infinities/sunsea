import React, { useState, useEffect, useCallback, useMemo } from "react";
import { toast } from "react-toastify";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import CustomButton from "../../../components/ui/Button/Button";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import { salesRepService } from "../../../services/salesRepService";
import type { SalesRep, AllocatedCustomer, AvailableCustomer } from "../../../types/salesRep.types";

interface CustomerAllocationModalProps {
  show: boolean;
  salesRep: SalesRep | null;
  onClose: () => void;
  onUpdated?: () => void;
}

export const CustomerAllocationModal: React.FC<CustomerAllocationModalProps> = ({
  show,
  salesRep,
  onClose,
  onUpdated,
}) => {
  const [allocatedList, setAllocatedList] = useState<AllocatedCustomer[]>([]);
  const [availableList, setAvailableList] = useState<AvailableCustomer[]>([]);
  const [loadingAllocated, setLoadingAllocated] = useState(false);
  const [loadingAvailable, setLoadingAvailable] = useState(false);

  // Search & Filter state
  const [searchAllocated, setSearchAllocated] = useState("");
  const [searchAvailable, setSearchAvailable] = useState("");
  const [selectedAvailableIds, setSelectedAvailableIds] = useState<Set<string>>(new Set());
  const [selectedAllocatedIds, setSelectedAllocatedIds] = useState<Set<string>>(new Set());
  const [onlyAssignedAreas, setOnlyAssignedAreas] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const repId = salesRep?.id;

  // Load Allocated Customers
  const loadAllocated = useCallback(async () => {
    if (!repId) return;
    setLoadingAllocated(true);
    try {
      const data = await salesRepService.fetchAllocatedCustomers(repId);
      setAllocatedList(data);
    } catch {
      toast.error("Failed to load allocated customers");
    } finally {
      setLoadingAllocated(false);
    }
  }, [repId]);

  // Load Available Customers
  const loadAvailable = useCallback(async () => {
    if (!repId) return;
    setLoadingAvailable(true);
    try {
      const data = await salesRepService.fetchAvailableCustomers(repId, {
        onlyAssignedAreas,
      });
      setAvailableList(data);
    } catch {
      toast.error("Failed to load available customers");
    } finally {
      setLoadingAvailable(false);
    }
  }, [repId, onlyAssignedAreas]);

  useEffect(() => {
    if (show && repId) {
      setSelectedAvailableIds(new Set());
      setSelectedAllocatedIds(new Set());
      setSearchAllocated("");
      setSearchAvailable("");
      loadAllocated();
      loadAvailable();
    }
  }, [show, repId, loadAllocated, loadAvailable]);

  // Filtered lists for display
  const filteredAllocated = useMemo(() => {
    if (!searchAllocated.trim()) return allocatedList;
    const term = searchAllocated.trim().toLowerCase();
    return allocatedList.filter(
      (c) =>
        c.firmName?.toLowerCase().includes(term) ||
        c.displayName?.toLowerCase().includes(term) ||
        c.customerCode?.toLowerCase().includes(term) ||
        c.city?.toLowerCase().includes(term) ||
        c.gstin?.toLowerCase().includes(term)
    );
  }, [allocatedList, searchAllocated]);

  const filteredAvailable = useMemo(() => {
    if (!searchAvailable.trim()) return availableList;
    const term = searchAvailable.trim().toLowerCase();
    return availableList.filter(
      (c) =>
        c.firmName?.toLowerCase().includes(term) ||
        c.displayName?.toLowerCase().includes(term) ||
        c.customerCode?.toLowerCase().includes(term) ||
        c.city?.toLowerCase().includes(term) ||
        c.gstin?.toLowerCase().includes(term)
    );
  }, [availableList, searchAvailable]);

  // Toggle selection
  const toggleSelectAvailable = (id: string) => {
    const next = new Set(selectedAvailableIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedAvailableIds(next);
  };

  const toggleSelectAllAvailable = () => {
    if (selectedAvailableIds.size === filteredAvailable.length && filteredAvailable.length > 0) {
      setSelectedAvailableIds(new Set());
    } else {
      setSelectedAvailableIds(new Set(filteredAvailable.map((c) => c.id)));
    }
  };

  const toggleSelectAllocated = (id: string) => {
    const next = new Set(selectedAllocatedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedAllocatedIds(next);
  };

  const toggleSelectAllAllocated = () => {
    if (selectedAllocatedIds.size === filteredAllocated.length && filteredAllocated.length > 0) {
      setSelectedAllocatedIds(new Set());
    } else {
      setSelectedAllocatedIds(new Set(filteredAllocated.map((c) => c.id)));
    }
  };

  // Perform Allocation
  const handleAllocateSelected = async () => {
    if (!repId || selectedAvailableIds.size === 0) return;
    setIsSubmitting(true);
    try {
      const customerIds = Array.from(selectedAvailableIds);
      const res = await salesRepService.allocateCustomers(repId, customerIds);
      toast.success(res.message || "Customers allocated successfully!");
      setSelectedAvailableIds(new Set());
      await Promise.all([loadAllocated(), loadAvailable()]);
      onUpdated?.();
    } catch (error: any) {
      const errRes = error?.response?.data;
      const errorMsg =
        errRes?.errors?.[0]?.message ||
        errRes?.message ||
        "Failed to allocate customers";
      toast.error(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Perform Bulk Remove (Only way to unassign customers)
  const handleRemoveSelected = async () => {
    if (!repId || selectedAllocatedIds.size === 0) return;
    setIsSubmitting(true);
    try {
      const customerIds = Array.from(selectedAllocatedIds);
      const res = await salesRepService.removeCustomers(repId, customerIds);
      toast.success(res.message || "Customers unassigned successfully!");
      setSelectedAllocatedIds(new Set());
      await Promise.all([loadAllocated(), loadAvailable()]);
      onUpdated?.();
    } catch (error: any) {
      const errRes = error?.response?.data;
      const errorMsg =
        errRes?.errors?.[0]?.message ||
        errRes?.message ||
        "Failed to remove customers";
      toast.error(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!show || !salesRep) return null;

  const renderCustomerRow = (
    cust: AvailableCustomer | AllocatedCustomer,
    isSelected: boolean,
    onToggle: () => void,
    isDanger = false
  ) => {
    const selectedClasses = isDanger
      ? "bg-rose-500/10 border-rose-500/40 text-ink ring-1 ring-rose-500/20"
      : "bg-primary/10 border-primary/40 text-ink ring-1 ring-primary/20";

    const checkboxAccent = isDanger ? "accent-rose-500" : "accent-primary";
    const codeColor = isDanger ? "text-rose-400" : "text-primary/90";

    const hasDistinctDisplayName =
      cust.displayName &&
      cust.displayName.trim().toLowerCase() !== cust.firmName?.trim().toLowerCase();

    return (
      <div
        key={cust.id}
        onClick={onToggle}
        className={`p-2.5 rounded-xl border text-xs flex items-center justify-between cursor-pointer select-none transition-all duration-150 ${
          isSelected
            ? selectedClasses
            : "bg-card-2 border-line-soft hover:border-line text-ink-subtle hover:text-ink hover:bg-card-3"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={onToggle}
            onClick={(e) => e.stopPropagation()}
            className={`rounded ${checkboxAccent} cursor-pointer shrink-0 w-4 h-4`}
          />
          <div className="truncate min-w-0">
            <div className="font-semibold text-ink truncate flex items-center gap-1.5">
              <span className="truncate">{cust.firmName || cust.displayName}</span>
              {hasDistinctDisplayName && (
                <span className="text-[11px] text-ink-muted truncate">({cust.displayName})</span>
              )}
            </div>
            <div className="text-[11px] text-ink-subtle flex items-center gap-2 mt-0.5 flex-wrap">
              <span className={`font-mono font-medium ${codeColor}`}>{cust.customerCode}</span>
              {cust.city && (
                <span>{cust.city}</span>
              )}
              {cust.customerGrade && (
                <span className="px-1.5 py-0.5 rounded bg-card border border-line-soft text-[10px] text-ink-muted">
                  {cust.customerGrade}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const modalTitle = (
    <div className="min-w-0">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-base font-bold text-ink">
          Customer Allocation &mdash; {salesRep.repCode}
        </span>
        <StatusBadge status={(salesRep.status || "Active").toUpperCase()} />
      </div>
      <p className="text-xs text-ink-subtle mt-0.5">
        <span className="font-semibold text-ink">{salesRep.employee?.fullName}</span>
        {salesRep.employee?.empCode && ` (${salesRep.employee.empCode})`} &bull; {salesRep.region || "All Regions"}
        {Array.isArray(salesRep.assignedAreas) && salesRep.assignedAreas.length > 0 && (
          <span className="ml-2 text-ink-muted">
            [Areas: {salesRep.assignedAreas.join(", ")}]
          </span>
        )}
      </p>
    </div>
  );

  const modalFooter = (
    <div className="w-full flex items-center justify-between gap-3">
      <span className="text-xs text-ink-subtle">
        Total Customers Allocated: <strong className="text-ink">{allocatedList.length}</strong>
      </span>
      <CustomButton text="Close" variant="secondary" onClick={onClose} />
    </div>
  );

  return (
    <CommonModal
      show={show}
      onHide={onClose}
      title={modalTitle}
      maxWidth="6xl"
      footer={modalFooter}
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 py-1">
        {/* ── LEFT PANE: Available Customers ── */}
        <div className="flex flex-col bg-card rounded-xl border border-line p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-ink">
                Available Customers
              </span>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-slate-800/80 text-white dark:bg-slate-700">
                {filteredAvailable.length}
              </span>
            </div>

            {Array.isArray(salesRep.assignedAreas) && salesRep.assignedAreas.length > 0 && (
              <button
                type="button"
                onClick={() => setOnlyAssignedAreas(!onlyAssignedAreas)}
                className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${
                  onlyAssignedAreas
                    ? "bg-primary text-white border-primary"
                    : "bg-card-2 text-ink-subtle border-line-soft hover:text-ink"
                }`}
              >
                Assigned Areas Only
              </button>
            )}
          </div>

          {/* Search Available */}
          <div className="mb-3">
            <SearchInput
              value={searchAvailable}
              onChange={(e) => setSearchAvailable(e.target.value)}
              placeholder="Search available customers by name, city, GSTIN..."
              fullWidthOnMobileOnly={false}
            />
          </div>

          {/* Action Bar for Available */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-line-soft text-xs text-ink-subtle">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={filteredAvailable.length > 0 && selectedAvailableIds.size === filteredAvailable.length}
                onChange={toggleSelectAllAvailable}
                className="rounded accent-primary cursor-pointer w-4 h-4"
              />
              <span>Select All ({selectedAvailableIds.size} selected)</span>
            </label>

            <CustomButton
              text={`Allocate (${selectedAvailableIds.size})`}
              variant="primary"
              onClick={handleAllocateSelected}
              disabled={selectedAvailableIds.size === 0 || isSubmitting}
            />
          </div>

          {/* Available Customer List */}
          <div className="overflow-y-auto max-h-[380px] min-h-[250px] space-y-1.5 pr-1">
            {loadingAvailable ? (
              <div className="flex flex-col items-center justify-center py-16 text-ink-subtle text-xs">
                <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-primary mb-2" />
                Loading available customers...
              </div>
            ) : filteredAvailable.length === 0 ? (
              <div className="text-center py-16 text-ink-subtle text-xs">
                No available customers found matching criteria.
              </div>
            ) : (
              filteredAvailable.map((cust) =>
                renderCustomerRow(
                  cust,
                  selectedAvailableIds.has(cust.id),
                  () => toggleSelectAvailable(cust.id),
                  false
                )
              )
            )}
          </div>
        </div>

        {/* ── RIGHT PANE: Currently Allocated Customers ── */}
        <div className="flex flex-col bg-card rounded-xl border border-line p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-ink">
                Allocated Customers
              </span>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                {allocatedList.length}
              </span>
            </div>
          </div>

          {/* Search Allocated */}
          <div className="mb-3">
            <SearchInput
              value={searchAllocated}
              onChange={(e) => setSearchAllocated(e.target.value)}
              placeholder="Search allocated customers..."
              fullWidthOnMobileOnly={false}
            />
          </div>

          {/* Action Bar for Allocated */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-line-soft text-xs text-ink-subtle">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={filteredAllocated.length > 0 && selectedAllocatedIds.size === filteredAllocated.length}
                onChange={toggleSelectAllAllocated}
                className="rounded accent-rose-500 cursor-pointer w-4 h-4"
              />
              <span>Select All ({selectedAllocatedIds.size} selected)</span>
            </label>

            <CustomButton
              text={`Unassign Selected (${selectedAllocatedIds.size})`}
              variant="danger"
              onClick={handleRemoveSelected}
              disabled={selectedAllocatedIds.size === 0 || isSubmitting}
            />
          </div>

          {/* Allocated Customer List */}
          <div className="overflow-y-auto max-h-[380px] min-h-[250px] space-y-1.5 pr-1">
            {loadingAllocated ? (
              <div className="flex flex-col items-center justify-center py-16 text-ink-subtle text-xs">
                <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-emerald-500 mb-2" />
                Loading allocated customers...
              </div>
            ) : filteredAllocated.length === 0 ? (
              <div className="text-center py-16 text-ink-subtle text-xs">
                No customers allocated to this Sales Rep yet.
              </div>
            ) : (
              filteredAllocated.map((cust) =>
                renderCustomerRow(
                  cust,
                  selectedAllocatedIds.has(cust.id),
                  () => toggleSelectAllocated(cust.id),
                  true
                )
              )
            )}
          </div>
        </div>
      </div>
    </CommonModal>
  );
};

export default CustomerAllocationModal;
