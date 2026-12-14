
import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-toastify";
import { FaCheck, FaSearch, FaUserCheck, FaMapMarkerAlt, FaCheckSquare, FaSquare } from "react-icons/fa";
import { GetState, GetCity } from "react-country-state-city";
import CustomButton from "../../../components/ui/Button/Button";
import BackButton from "../../../components/ui/BackButton/BackButton";
import TextInput from "../../../components/form/TextInput/TextInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import AutocompleteInput from "../../../components/form/AutocompleteInput/AutocompleteInput";
import MultiSelect from "../../../components/form/multiSelect/MultiSelect";
import CommonConfirmModal from "../../../components/ui/CommonConfirmModal/CommonConfirmModal";
import { useEmployees } from "../../../hooks/useEmployees";
import { useDirtyNavGuard } from "../../../hooks/useDirtyNavGuard";
import { useFormShortcuts } from "../../../hooks/useFormShortcuts";
import { useFormKeyboardNav } from "../../../hooks/useFormKeyboardNav";
import { markStaleByPrefix } from "../../../hooks/useListCache";
import { salesRepService } from "../../../services/salesRepService";
import type { SalesRep, SalesRepFormData, AvailableCustomer } from "../../../types/salesRep.types";
import { triggerSafeBack } from "../../../providers/NavigationHistoryProvider";

const INDIA_COUNTRY_ID = 101;

interface StateCityOption {
  id: number;
  name: string;
  state_code?: string;
  [key: string]: any;
}

const STATUS_OPTIONS = [
  { value: "Active", label: "Active" },
  { value: "Inactive", label: "Inactive" },
];

const salesRepSchema = z.object({
  repCode: z.string().min(1, "Rep Code is required"),
  employeeId: z.string().min(1, "Please select an Employee"),
  region: z.string().trim().min(1, "Region / Territory is required"),
  status: z.enum(["Active", "Inactive"]),
  remarks: z.string().optional().nullable(),
});

type FormValues = z.infer<typeof salesRepSchema>;

const defaultValues: FormValues = {
  repCode: "",
  employeeId: "",
  region: "",
  status: "Active",
  remarks: "",
};

export const SalesRepFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const isEditMode = Boolean(id);

  const { employees, loadEmployees } = useEmployees();
  const [existingSalesReps, setExistingSalesReps] = useState<SalesRep[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [customerValidationError, setCustomerValidationError] = useState<string | null>(null);

  // States and Cities data from react-country-state-city
  const [states, setStates] = useState<StateCityOption[]>([]);
  const [selectedState, setSelectedState] = useState<string>("Tamil Nadu");
  const [cities, setCities] = useState<StateCityOption[]>([]);

  // Customer selection list per selected cities
  const [customersInAreas, setCustomersInAreas] = useState<AvailableCustomer[]>([]);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(new Set());
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [activeCityTab, setActiveCityTab] = useState<string>("ALL");
  const [customerSearch, setCustomerSearch] = useState<string>("");

  // Clear customer validation error when customers are selected
  useEffect(() => {
    if (selectedCustomerIds.size > 0) {
      setCustomerValidationError(null);
    }
  }, [selectedCustomerIds.size]);

  // Unsaved changes confirm modal
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const proceedRef = useRef<(() => void) | null>(null);
  const resetRef = useRef<(() => void) | null>(null);
  const handleSaveRef = useRef<() => void>(() => {});
  const isDirtyRef = useRef(false);
  const saveConfirmOpenRef = useRef(false);
  useEffect(() => { saveConfirmOpenRef.current = saveConfirmOpen; }, [saveConfirmOpen]);

  const formRef = useRef<HTMLFormElement>(null);
  const handleFormKeyDown = useFormKeyboardNav(formRef);

  const {
    control,
    handleSubmit,
    setValue,
    reset,
    watch,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(salesRepSchema),
    defaultValues,
  });

  useDirtyNavGuard(isDirty, (proceed, resetGuard) => {
    proceedRef.current = proceed;
    resetRef.current = resetGuard;
    setSaveConfirmOpen(true);
  });

  useEffect(() => { isDirtyRef.current = isDirty; }, [isDirty]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector("[data-select-portal], [data-dropdown-open='true'], [role='dialog']:not([aria-hidden='true'])")) return;
      e.preventDefault();
      e.stopPropagation();
      if (saveConfirmOpenRef.current) {
        setSaveConfirmOpen(false);
        if (resetRef.current) {
          const r = resetRef.current;
          proceedRef.current = null;
          resetRef.current = null;
          r();
        }
      } else if (isDirtyRef.current) {
        setSaveConfirmOpen(true);
      } else {
        triggerSafeBack();
      }
    };
    window.addEventListener("keydown", handleEsc, { capture: true });
    return () => window.removeEventListener("keydown", handleEsc, { capture: true });
  }, []);

  useFormShortcuts({
    onSave: () => handleSaveRef.current(),
    autoFocusField: isEditMode ? "region" : "employeeId",
  });

  // Auto-focus first field immediately on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      if (isEditMode) {
        const regionEl = document.querySelector<HTMLInputElement>('input[name="region"]');
        regionEl?.focus();
      } else {
        const empEl = document.querySelector<HTMLInputElement>(
          'input[name="employeeId"], [data-nav-default], [data-autocomplete]'
        );
        empEl?.focus();
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [isEditMode, loadingData]);

  // Load Employees on Mount
  useEffect(() => {
    loadEmployees({ limit: 1000, status: "active" });
  }, [loadEmployees]);

  // Load India States on Mount
  useEffect(() => {
    GetState(INDIA_COUNTRY_ID)
      .then((result: StateCityOption[]) => {
        setStates(result || []);
        if (result && result.length > 0 && !selectedState) {
          const tn = result.find((s) => s.name.toLowerCase().includes("tamil"));
          setSelectedState(tn ? tn.name : result[0].name);
        }
      })
      .catch(() => {
        setStates([]);
      });
  }, []);

  // Load Cities when selectedState changes
  useEffect(() => {
    if (!selectedState || states.length === 0) {
      setCities([]);
      return;
    }

    const matchedState = states.find(
      (s) => s.name.toLowerCase() === selectedState.toLowerCase()
    );

    if (matchedState) {
      GetCity(INDIA_COUNTRY_ID, matchedState.id)
        .then((result: StateCityOption[]) => {
          setCities(result || []);
        })
        .catch(() => {
          setCities([]);
        });
    } else {
      setCities([]);
    }
  }, [selectedState, states]);

  // Fetch Customers when Assigned Areas Change
  const loadCustomersForAreas = useCallback(async (areaList: string[]) => {
    if (!areaList || areaList.length === 0) {
      setCustomersInAreas([]);
      return;
    }
    setLoadingCustomers(true);
    try {
      const data = await salesRepService.fetchCustomersByAreas({ areas: areaList });
      setCustomersInAreas(data || []);
    } catch {
      // silently handle
      setCustomersInAreas([]);
    } finally {
      setLoadingCustomers(false);
    }
  }, []);

  useEffect(() => {
    loadCustomersForAreas(areas);
  }, [areas, loadCustomersForAreas]);

  // Load Existing Data or Next Code
  useEffect(() => {
    let isMounted = true;

    const initForm = async () => {
      if (isEditMode && id) {
        setLoadingData(true);
        try {
          const data = await salesRepService.fetchById(id);
          if (isMounted) {
            reset({
              repCode: data.repCode,
              employeeId: String(data.employeeId),
              region: data.region || "",
              status: data.status as "Active" | "Inactive",
              remarks: data.remarks || "",
            });
            const repAreas = Array.isArray(data.assignedAreas) ? data.assignedAreas : [];
            setAreas(repAreas);

            // Pre-select allocated customer IDs
            const allocatedIds = new Set<string>();
            if (Array.isArray(data.allocatedCustomers)) {
              data.allocatedCustomers.forEach((ac: any) => {
                const cid = ac?.customer?.id || ac?.customerId || ac?.id;
                if (cid) allocatedIds.add(String(cid));
              });
            }
            setSelectedCustomerIds(allocatedIds);
          }
        } catch {
          toast.error("Failed to load Sales Rep details");
          navigate("/sales-reps");
        } finally {
          if (isMounted) setLoadingData(false);
        }
      } else {
        try {
          const nextCode = await salesRepService.fetchNextCode();
          if (isMounted) {
            setValue("repCode", nextCode || "SR-001");
          }
        } catch {
          if (isMounted) setValue("repCode", "SR-001");
        }
      }
    };

    initForm();

    return () => {
      isMounted = false;
    };
  }, [isEditMode, id, reset, setValue, navigate]);

  // Load existing sales reps to disable already-assigned employees
  useEffect(() => {
    let isMounted = true;
    salesRepService
      .fetchAll({ pageSize: 10000 })
      .then((res) => {
        if (isMounted) {
          setExistingSalesReps(res.data || []);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  const assignedEmployeeMap = useMemo(() => {
    const map = new Map<string, { repCode: string; salesRepId: string }>();
    for (const rep of existingSalesReps) {
      if (rep.employeeId) {
        map.set(String(rep.employeeId), {
          repCode: rep.repCode,
          salesRepId: rep.id,
        });
      }
    }
    return map;
  }, [existingSalesReps]);

  // Employee Autocomplete Options
  const employeeOptions = useMemo(() => {
    return employees.map((emp: any) => {
      const empIdStr = String(emp.id);
      const assigned = assignedEmployeeMap.get(empIdStr);
      // In edit mode, allow the current sales rep's own employee
      const isAlreadyAssigned = isEditMode
        ? Boolean(assigned && assigned.salesRepId !== id)
        : Boolean(assigned);

      const name = emp.fullName || emp.empCode || `Employee #${emp.id}`;
      const code = emp.empCode || "";

      return {
        value: empIdStr,
        label: name,
        selectedLabel: code ? `${name} (${code})` : name,
        disabled: isAlreadyAssigned,
        info: code ? (
          <span className="font-mono text-xs text-primary">{code}</span>
        ) : null,
      };
    });
  }, [employees, assignedEmployeeMap, isEditMode, id]);

  // State Options
  const stateOptions = useMemo(() => {
    return states.map((s) => ({ value: s.name, label: s.name }));
  }, [states]);

  // City MultiSelect Options
  const cityOptions = useMemo(() => {
    return cities.map((c) => ({ value: c.name, label: c.name }));
  }, [cities]);

  // Filtered Customers based on Tab & Search
  const filteredCustomers = useMemo(() => {
    return customersInAreas.filter((c) => {
      // City tab filter
      if (activeCityTab !== "ALL") {
        const cCity = (c.city || "").toLowerCase().trim();
        const tabCity = activeCityTab.toLowerCase().trim();
        if (!cCity.includes(tabCity) && !tabCity.includes(cCity)) {
          return false;
        }
      }

      // Search term filter
      if (customerSearch.trim()) {
        const q = customerSearch.toLowerCase().trim();
        const matchesFirm = (c.firmName || "").toLowerCase().includes(q);
        const matchesDisplay = (c.displayName || "").toLowerCase().includes(q);
        const matchesCode = (c.customerCode || "").toLowerCase().includes(q);
        const matchesMobile = (c.mobile || "").toString().toLowerCase().includes(q);
        const matchesCity = (c.city || "").toLowerCase().includes(q);
        return matchesFirm || matchesDisplay || matchesCode || matchesMobile || matchesCity;
      }

      return true;
    });
  }, [customersInAreas, activeCityTab, customerSearch]);

  // Customer Checkbox Handlers
  const handleToggleCustomer = (customerId: string) => {
    setSelectedCustomerIds((prev) => {
      const next = new Set(prev);
      if (next.has(customerId)) next.delete(customerId);
      else next.add(customerId);
      return next;
    });
  };

  const handleSelectAllVisible = () => {
    setSelectedCustomerIds((prev) => {
      const next = new Set(prev);
      filteredCustomers.forEach((c) => next.add(c.id));
      return next;
    });
  };

  const handleDeselectAllVisible = () => {
    setSelectedCustomerIds((prev) => {
      const next = new Set(prev);
      filteredCustomers.forEach((c) => next.delete(c.id));
      return next;
    });
  };

  const isAllVisibleSelected = filteredCustomers.length > 0 && filteredCustomers.every((c) => selectedCustomerIds.has(c.id));

  // Submit Handler
  const onSubmit = async (values: FormValues) => {
    if (!values.region || !values.region.trim()) {
      toast.error("Region / Territory is required");
      return;
    }

    if (selectedCustomerIds.size === 0) {
      const msg =
        areas.length === 0
          ? "Please select Assigned Cities and allocate at least one customer"
          : "Please allocate at least one customer for this Sales Rep";
      toast.error(msg);
      setCustomerValidationError(msg);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: SalesRepFormData & { customerIds: string[] } = {
        repCode: values.repCode,
        employeeId: values.employeeId,
        assignedAreas: areas,
        region: values.region.trim(),
        status: values.status,
        remarks: values.remarks || null,
        customerIds: Array.from(selectedCustomerIds),
      };

      if (isEditMode && id) {
        await salesRepService.update(id, payload);
        toast.success("Sales Rep and Customer Allocations updated successfully!");
        markStaleByPrefix("salesReps:");
        navigate("/sales-reps");
      } else {
        await salesRepService.create(payload);
        toast.success("Sales Rep created with allocated customers successfully!");
        markStaleByPrefix("salesReps:");
        navigate("/sales-reps");
      }
    } catch (error: any) {
      const errRes = error?.response?.data;
      const errorMsg =
        errRes?.errors?.[0]?.message ||
        errRes?.message ||
        "Failed to save Sales Rep";
      toast.error(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  handleSaveRef.current = () => {
    if (!isSubmitting) {
      handleSubmit(onSubmit)();
    }
  };

  if (loadingData) {
    return (
      <div className="flex items-center justify-center min-h-[350px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  const currentRepCode = watch("repCode");

  return (
    <div data-escape-guarded="true" className="w-full flex-1 flex flex-col min-h-0">
      <div className="w-full flex-1 flex flex-col bg-card rounded-2xl shadow-sm border border-line overflow-hidden min-h-[calc(100vh-140px)]">
        {/* Header */}
        <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-b border-line">
          <div>
            <h2 className="text-base font-bold text-ink">
              {isEditMode ? "Edit Sales Rep" : "Create Sales Rep"}
            </h2>
          </div>
          <BackButton text="Back to List" onClick={() => navigate("/sales-reps")} />
        </div>

        {/* Form Body */}
        <form
          ref={formRef}
          onSubmit={handleSubmit(onSubmit)}
          onKeyDown={handleFormKeyDown}
          className="p-5 space-y-6 overflow-y-auto flex-1"
        >
          {/* Main Grid: 2 rows x 3 columns */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-4">
            {/* Row 1 - Col 1: Select Employee */}
            <div className="w-full">
              <Controller
                name="employeeId"
                control={control}
                render={({ field }) => (
                  <AutocompleteInput
                    label="Select Employee"
                    name={field.name}
                    value={field.value}
                    options={employeeOptions}
                    required
                    disabled={isEditMode}
                    autoFocus={!isEditMode}
                    dataNavDefault={!isEditMode}
                    onChange={(val) => field.onChange(val)}
                    placeholder="Search active employee..."
                    error={errors.employeeId?.message}
                  />
                )}
              />
            </div>

            {/* Row 1 - Col 2: Region / Territory */}
            <div className="w-full">
              <Controller
                name="region"
                control={control}
                render={({ field }) => (
                  <TextInput
                    label="Region / Territory"
                    name={field.name}
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder="e.g. South Zone"
                    required
                    error={errors.region?.message}
                  />
                )}
              />
            </div>

            {/* Row 1 - Col 3: Status */}
            <div className="w-full">
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <SelectInput
                    label="Status"
                    name={field.name}
                    value={field.value}
                    options={STATUS_OPTIONS}
                    required
                    onChange={field.onChange}
                    error={errors.status?.message}
                  />
                )}
              />
            </div>

            {/* Row 2 - Col 1: State (Separate Field) */}
            <div className="w-full">
              <SelectInput
                label="State"
                name="state"
                value={selectedState}
                options={stateOptions}
                onChange={(e) => setSelectedState(e.target.value)}
                searchable={true}
              />
            </div>

            {/* Row 2 - Col 2: Assigned Cities (Separate Multi-Select Field) */}
            <div className="w-full">
              <MultiSelect
                label="Assigned Cities"
                name="assignedCities"
                options={cityOptions}
                value={areas}
                onChange={(_name, vals) => setAreas(vals)}
                placeholder="-- Select Cities --"
                maxDisplayTags={2}
              />
            </div>

            {/* Row 2 - Col 3: Remarks */}
            <div className="w-full">
              <Controller
                name="remarks"
                control={control}
                render={({ field }) => (
                  <TextInput
                    label="Remarks"
                    name={field.name}
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder="Remarks..."
                  />
                )}
              />
            </div>
          </div>

          {/* Customer Allocation Section (Mandatory) */}
          <div className="pt-2 space-y-3">
            {areas.length === 0 ? (
              <div className={`p-4 rounded-xl border border-dashed transition-colors text-center ${
                customerValidationError ? "border-red-500 bg-red-500/5" : "border-line-soft bg-card-2/50"
              }`}>
                <div className="flex items-center justify-center gap-1.5 mb-1">
                  <FaUserCheck className="text-primary" size={14} />
                  <p className="text-xs font-bold text-ink">
                    Customer Allocation <span className="text-red-500 font-bold">*</span>
                  </p>
                </div>
                <p className="text-[11px] text-ink-subtle">
                  Please select one or more <span className="font-semibold text-ink">Assigned Cities</span> above to view and allocate customers. At least 1 customer is mandatory.
                </p>
                {customerValidationError && (
                  <p className="text-xs text-red-500 font-semibold mt-2">{customerValidationError}</p>
                )}
              </div>
            ) : (
              <>
                {/* Header & Filter Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-line">
                  <div className="flex items-center gap-2">
                    <FaUserCheck className="text-primary" size={14} />
                    <h4 className="text-sm font-bold text-ink flex items-center gap-1">
                      Customer Allocation <span className="text-red-500 font-bold">*</span>
                    </h4>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                      selectedCustomerIds.size > 0
                        ? "bg-primary/15 text-primary"
                        : "bg-red-500/15 text-red-500"
                    }`}>
                      {selectedCustomerIds.size} Selected {selectedCustomerIds.size === 0 ? "(At least 1 required)" : ""}
                    </span>
                  </div>

                <div className="flex items-center gap-2">
                  {/* Search Customer */}
                  <div className="relative w-48 sm:w-60">
                    <FaSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-subtle" size={11} />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search customer / city..."
                      className="w-full pl-7 pr-2.5 py-1 bg-card-2 border border-line-soft rounded-lg text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:border-primary"
                    />
                  </div>

                  {/* Select All Toggle */}
                  <button
                    type="button"
                    onClick={isAllVisibleSelected ? handleDeselectAllVisible : handleSelectAllVisible}
                    className="text-xs px-2.5 py-1 rounded-lg border border-line-soft bg-card hover:bg-card-2 text-ink transition-colors font-medium cursor-pointer"
                  >
                    {isAllVisibleSelected ? "Deselect All" : "Select All"}
                  </button>
                </div>
              </div>

              {/* City Filter Pills */}
              <div className="flex flex-wrap gap-1.5 items-center">
                <span className="text-xs text-ink-subtle mr-1">Filter by City:</span>
                <button
                  type="button"
                  onClick={() => setActiveCityTab("ALL")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    activeCityTab === "ALL"
                      ? "bg-primary text-white"
                      : "bg-card-2 text-ink hover:bg-primary/10 hover:text-primary border border-line-soft"
                  }`}
                >
                  All Cities ({customersInAreas.length})
                </button>
                {areas.map((city) => {
                  const count = customersInAreas.filter(
                    (c) => c.city && c.city.toLowerCase().includes(city.toLowerCase())
                  ).length;
                  const isActive = activeCityTab.toLowerCase() === city.toLowerCase();
                  return (
                    <button
                      key={city}
                      type="button"
                      onClick={() => setActiveCityTab(city)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? "bg-primary text-white"
                          : "bg-card-2 text-ink hover:bg-primary/10 hover:text-primary border border-line-soft"
                      }`}
                    >
                      <FaMapMarkerAlt size={10} />
                      <span>{city}</span>
                      <span className="opacity-70 text-[11px]">({count})</span>
                    </button>
                  );
                })}
              </div>

              {/* Customers List Table / Cards with Minimum Height and Scroll Option */}
              <div className="border border-line rounded-xl overflow-hidden bg-card min-h-[260px] max-h-[380px] flex flex-col">
                {loadingCustomers ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-10 text-xs text-ink-subtle">
                    <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-primary mb-2" />
                    Loading customers in selected cities...
                  </div>
                ) : filteredCustomers.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center py-8 text-xs text-ink-subtle">
                    No active customers found {activeCityTab !== "ALL" ? `in "${activeCityTab}"` : "in selected cities"}.
                  </div>
                ) : (
                  <div className="overflow-y-auto flex-1 divide-y divide-line-soft custom-scrollbar">
                    {filteredCustomers.map((customer) => {
                      const isSelected = selectedCustomerIds.has(customer.id);
                      return (
                        <div
                          key={customer.id}
                          onClick={() => handleToggleCustomer(customer.id)}
                          className={`flex items-center justify-between p-3 cursor-pointer transition-colors ${
                            isSelected ? "bg-primary/10" : "hover:bg-card-2"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <button
                              type="button"
                              className="text-primary text-base shrink-0 focus:outline-none"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleCustomer(customer.id);
                              }}
                            >
                              {isSelected ? (
                                <FaCheckSquare className="text-primary" />
                              ) : (
                                <FaSquare className="text-ink-subtle hover:text-primary" />
                              )}
                            </button>

                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-primary">
                                  {customer.customerCode}
                                </span>
                                <span className="text-xs font-bold text-ink truncate">
                                  {customer.firmName}
                                </span>
                                {customer.displayName && customer.displayName !== customer.firmName && (
                                  <span className="text-xs text-ink-subtle truncate">
                                    ({customer.displayName})
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-ink-subtle mt-0.5">
                                {customer.city && (
                                  <span className="inline-flex items-center gap-1">
                                    <FaMapMarkerAlt size={9} />
                                    {customer.city}
                                  </span>
                                )}
                                {customer.mobile && <span>&bull; {customer.mobile}</span>}
                                {customer.customerType && (
                                  <span>&bull; {customer.customerType}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            {isSelected && (
                              <span className="text-[11px] font-semibold text-primary px-2 py-0.5 rounded-full bg-primary/20">
                                Allocated
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              {customerValidationError && (
                <p className="text-xs text-red-500 font-semibold px-1">{customerValidationError}</p>
              )}
            </>
          )}
        </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row justify-end items-center gap-3 pt-4 border-t border-line">
            <CustomButton
              text="Cancel"
              variant="danger"
              type="button"
              onClick={() => navigate("/sales-reps")}
              disabled={isSubmitting}
            />
            <CustomButton
              text={isSubmitting ? "Saving..." : isEditMode ? "Update Rep" : "Save Sales Rep"}
              icon={FaCheck}
              variant="primary"
              type="submit"
              disabled={isSubmitting}
            />
          </div>
        </form>
      </div>

      {/* Discard Modal */}
      <CommonConfirmModal
        show={saveConfirmOpen}
        onHide={() => {
          setSaveConfirmOpen(false);
          if (resetRef.current) resetRef.current();
        }}
        onConfirm={() => {
          setSaveConfirmOpen(false);
          handleSaveRef.current();
        }}
        onCancel={() => {
          setSaveConfirmOpen(false);
          if (proceedRef.current) proceedRef.current();
          else triggerSafeBack();
        }}
        title="Discard Changes?"
        message="Are you sure you want to leave? Any unsaved details will be lost."
        confirmText="Save"
        cancelText="Discard"
        cancelVariant="danger"
        confirmVariant="primary"
        confirmIcon={FaCheck}
      />
    </div>
  );
};

export default SalesRepFormPage;
