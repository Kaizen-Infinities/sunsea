import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useFormShortcuts } from "../../../hooks/useFormShortcuts";
import { useFormKeyboardNav } from "../../../hooks/useFormKeyboardNav";
import { useDirtyNavGuard, discardAndLeave } from "../../../hooks/useDirtyNavGuard";
import CommonConfirmModal from "../../../components/ui/CommonConfirmModal/CommonConfirmModal";
import { FaCheck, FaPrint, FaDownload, FaTimes, FaExclamationTriangle } from "react-icons/fa";
import { checkCustomerCreditLimit } from "../../../utils/creditLimitUtils";
import { useAppSelector } from "../../../hooks/reduxHooks";
import { SalesOrderDeliveryEstimate } from "../../../components/salesOrder/SalesOrderDeliveryEstimate";
import BusyItemsTable from "../../../components/form/OrderItemsTable/BusyItemsTable";
import type { BusyColumn } from "../../../components/form/OrderItemsTable/BusyItemsTable";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { useForm, useFieldArray, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import TextInput from "../../../components/form/TextInput/TextInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import AutocompleteInput from "../../../components/form/AutocompleteInput/AutocompleteInput";
import type { AutocompleteOption } from "../../../components/form/AutocompleteInput/AutocompleteInput";
import CustomButton from "../../../components/ui/Button/Button";
import BackButton from "../../../components/ui/BackButton/BackButton";
import { useCustomers } from "../../../hooks/useCustomers";
import { salesOrderService } from "../../../services/salesOrderService";
import { useEmployees } from "../../../hooks/useEmployees";
import { useRoles } from "../../../hooks/useRoles";
import { salesProductService } from "../../../services/salesProductService";
import { ORDER_SOURCE_OPTIONS, ORDER_SOURCE_NEEDS_EMPLOYEE, ORDER_SOURCE_NEEDS_REFERRAL, ORDER_SOURCE_NEEDS_DEALER } from "../../../constants/selectOption";
import { companyService } from "../../../services/companyService";
import { salesInvoiceService } from "../../../services/salesInvoiceService";
import { usePermission } from "../../../hooks/usePermission";
import { formatDate } from "../../../utils/dateUtils";
import { formatAmountOnBlur } from "../../../utils/pricingUtils";
import { triggerSafeBack } from "../../../providers/NavigationHistoryProvider";

// ─── Zod Schemas ──────────────────────────────────────────────────────────────

const componentSchema = z.object({
    componentProductId: z.string(),
    productName: z.string(),
    perUnit: z.number(),
    included: z.boolean(),
    quantity: z.string(),
});

const orderItemSchema = z.object({
    salesProductId: z.string().min(1, "Sales product is required"),
    orderQuantity: z.string().refine(val => Number(val) > 0, "Quantity must be greater than 0"),
    unit: z.string().optional(),
    unitPrice: z.string().optional(),
    components: z.array(componentSchema),
});

const salesOrderSchema = z
    .object({
        id: z.number().optional(),
        orderNo: z.string().min(1, "Order No is required"),
        orderDate: z.string().min(1, "Order Date is required"),
        customerId: z.string().min(1, "Customer is required"),
        mobile: z.string().optional().nullable(),
        orderSource: z.string().optional().default(""),
        sourceEmployeeId: z.string().optional().nullable(),   // Employee BigInt as string
        referredByCustomerId: z.string().optional().nullable(),
        referredByName: z.string().optional().nullable(),
        isInterState: z.boolean(),
        items: z.array(orderItemSchema).min(1, "At least one item is required"),
        narration: z.string().optional(),
    })
    .superRefine((data, ctx) => {
        if (ORDER_SOURCE_NEEDS_EMPLOYEE.includes(data.orderSource ?? "") && !data.sourceEmployeeId) {
            ctx.addIssue({ code: "custom", message: "Please select the responsible employee", path: ["sourceEmployeeId"] });
        }
        if (ORDER_SOURCE_NEEDS_REFERRAL.includes(data.orderSource ?? "") && !data.referredByCustomerId && !data.referredByName?.trim()) {
            ctx.addIssue({ code: "custom", message: "Please select a customer or enter a referral name", path: ["referredByName"] });
        }
        if (ORDER_SOURCE_NEEDS_DEALER.includes(data.orderSource ?? "") && !data.referredByName?.trim()) {
            ctx.addIssue({ code: "custom", message: "Please enter dealer / agent name", path: ["referredByName"] });
        }
    });

// ─── Types ────────────────────────────────────────────────────────────────────

type ComponentItem = {
    componentProductId: string;
    productName: string;
    perUnit: number;
    included: boolean;
    quantity: string;
};

type SalesOrderFormValues = {
    id?: number;
    orderNo: string;
    orderDate: string;
    customerId: string;
    mobile?: string | null;
    orderSource?: string;
    sourceEmployeeId?: string | null;
    referredByCustomerId?: string | null;
    referredByName?: string | null;
    isInterState: boolean;
    items: Array<{ salesProductId: string; orderQuantity: string; unit?: string; unitPrice?: string; components: ComponentItem[] }>;
    narration?: string;
};

const today = new Date().toISOString().split("T")[0];

const defaultValues: SalesOrderFormValues = {
    id: undefined,
    orderNo: "",
    orderDate: today,
    customerId: "",
    mobile: "",
    orderSource: "",
    sourceEmployeeId: null,
    referredByCustomerId: null,
    referredByName: null,
    isInterState: false,
    items: [{ salesProductId: "", orderQuantity: "", unit: "Pcs.", unitPrice: "", components: [] }],
    narration: "",
};

// ─── Helper ───────────────────────────────────────────────────────────────────

const Err: React.FC<{ message?: string }> = ({ message }) =>
    message ? <div className="text-red-500 mt-1 text-sm">{message}</div> : null;

/** Build components list from a SalesProduct, filtered to SALES_PRODUCTION only */
function buildComponents(sp: any, orderQty: number = 1): ComponentItem[] {
    const list = (sp?.components || [])
        .filter((comp: any) => comp.componentProduct?.productType === "SALES_PRODUCTION")
        .map((comp: any) => {
            const perUnit = Number(comp.quantity ?? 1);
            return {
                componentProductId: String(comp.componentProductId),
                productName: comp.componentProduct?.productName || comp.componentProduct?.productCode || String(comp.componentProductId),
                perUnit,
                included: true,
                quantity: String(perUnit * orderQty),
            };
        });
    if (list.length === 0 && sp?.id) {
        return [{
            componentProductId: String(sp.id),
            productName: sp.salesProductName || sp.salesProductCode || String(sp.id),
            perUnit: 1,
            included: true,
            quantity: String(orderQty),
        }];
    }
    return list;
}

/** Compute live available stock for a SalesProduct based on its component products */
function computeSalesProductLiveStock(sp: any): number {
    if (!sp) return 0;
    const comps = (sp.components || []).filter((c: any) => c?.componentProduct);
    if (comps.length === 0) {
        return (sp.stocks || []).reduce((sum: number, s: any) => sum + Number(s.onHandQty || 0), 0);
    }
    const possibleQuantities = comps.map((c: any) => {
        const prodStocks = c.componentProduct?.finishedGoodsStocks || [];
        const totalCompStock = prodStocks.reduce((sum: number, s: any) => sum + Number(s.onHandQty || 0), 0);
        const perUnit = Number(c.quantity || 1);
        return perUnit > 0 ? Math.floor(totalCompStock / perUnit) : 0;
    });
    return Math.max(0, Math.min(...possibleQuantities));
}

/** Get total on-hand stock for a component product across all stores */
function getComponentProductStock(componentProduct: any): number {
    const prodStocks = componentProduct?.finishedGoodsStocks || [];
    return prodStocks.reduce((sum: number, s: any) => sum + Number(s.onHandQty || 0), 0);
}

function getEmployeeRoleId(emp: any): string {
    if (!emp) return "";
    return String(emp.roleId ?? emp.role?.id ?? emp.user?.roleId ?? emp.user?.role?.id ?? emp.designationId ?? "");
}

/** Resolve grade-specific rate for a product or component product */
function getGradeRateForProduct(prodOrComp: any, gradeName?: string, typeName?: string): number {
    if (!prodOrComp) return 0;
    let gr = prodOrComp.gradeRates;
    if (typeof gr === "string") {
        try { gr = JSON.parse(gr); } catch {}
    }
    if (gr && typeof gr === "object") {
        if (gradeName) {
            const gClean = gradeName.toUpperCase().replace(/[^A-Z0-9]/g, "");
            for (const [k, val] of Object.entries(gr)) {
                const kClean = k.toUpperCase().replace(/[^A-Z0-9]/g, "");
                if (kClean === gClean || kClean.endsWith(gClean) || gClean.endsWith(kClean)) {
                    if (val != null && !isNaN(Number(val)) && Number(val) > 0) {
                        return Number(val);
                    }
                }
            }
        }
        if (typeName) {
            const tClean = typeName.toUpperCase().replace(/[^A-Z0-9]/g, "");
            for (const [k, val] of Object.entries(gr)) {
                const kClean = k.toUpperCase().replace(/[^A-Z0-9]/g, "");
                if (kClean === tClean || kClean.endsWith(tClean) || tClean.endsWith(kClean)) {
                    if (val != null && !isNaN(Number(val)) && Number(val) > 0) {
                        return Number(val);
                    }
                }
            }
        }
    }
    return Number(prodOrComp.rate || prodOrComp.b2b || prodOrComp.mrp || 0);
}

/** Compute sales product unit price from included components (or product rate if unbundled/override) */
function computeSalesProductUnitPriceForComponents(
    sp: any,
    components: ComponentItem[] | undefined,
    gradeName?: string,
    typeName?: string
): number {
    if (!sp) return 0;
    const spComps = sp.components || [];
    if (spComps.length === 0) {
        const spGradeRate = getGradeRateForProduct(sp, gradeName, typeName);
        return spGradeRate > 0 ? spGradeRate : Number(sp.rate || sp.price || sp.unitPrice || 0);
    }

    const hasCompState = Array.isArray(components) && components.length > 0;
    const allIncluded = !hasCompState || components.every(c => c.included);

    if (allIncluded) {
        const spGradeRate = getGradeRateForProduct(sp, gradeName, typeName);
        if (spGradeRate > 0 && sp.gradeRates) return spGradeRate;
    }

    if (hasCompState) {
        const includedComps = components.filter(c => c.included);
        if (includedComps.length === 0) return 0;
        const includedSum = includedComps.reduce((acc, c) => {
            const spComp = spComps.find((sc: any) => String(sc.componentProductId) === String(c.componentProductId));
            const rate = getGradeRateForProduct(spComp?.componentProduct, gradeName, typeName);
            const perUnit = Number(spComp?.quantity ?? c.perUnit) || 1;
            return acc + rate * perUnit;
        }, 0);
        if (includedSum > 0 || !allIncluded) return includedSum;
    } else {
        const sum = spComps.reduce((acc: number, c: any) => {
            const rate = getGradeRateForProduct(c.componentProduct, gradeName, typeName);
            return acc + rate * Number(c.quantity || 1);
        }, 0);
        if (sum > 0) return sum;
    }

    const spGradeRate = getGradeRateForProduct(sp, gradeName, typeName);
    return spGradeRate > 0 ? spGradeRate : Number(sp.rate || sp.price || sp.unitPrice || 0);
}

/** Reconstruct form items from saved SalesOrder items and SalesProducts */
type FormItem = { salesProductId: string; orderQuantity: string; unit?: string; unitPrice?: string; components: ComponentItem[] };

function reconstructFormItems(orderItems: any[], salesProducts: any[]): FormItem[] {
    if (!Array.isArray(orderItems) || orderItems.length === 0) {
        return [{ salesProductId: "", orderQuantity: "", unit: "Pcs.", unitPrice: "", components: [] }];
    }

    const result: FormItem[] = [];
    const processedOrderItemIds = new Set<any>();

    // Group order items by salesProductId when available
    const groupedBySp = new Map<string, any[]>();
    const ungroupedItems: any[] = [];

    orderItems.forEach(oi => {
        const spId = oi.salesProductId ? String(oi.salesProductId) : null;
        if (spId) {
            if (!groupedBySp.has(spId)) groupedBySp.set(spId, []);
            groupedBySp.get(spId)!.push(oi);
        } else {
            ungroupedItems.push(oi);
        }
    });

    // Process items that have salesProductId — exact grouping
    groupedBySp.forEach((items, spIdStr) => {
        const sp = salesProducts.find(s => String(s.id) === spIdStr);
        if (!sp) return;

        items.forEach(oi => processedOrderItemIds.add(oi.id || oi.productId));

        const spComps = (sp?.components || []).filter(
            (comp: any) => comp.componentProduct?.productType === "SALES_PRODUCTION"
        );

        const firstMatch = items[0];
        const matchingSpComp = spComps.find(
            (c: any) => String(c.componentProductId) === String(firstMatch.productId)
        );
        const perUnit = Number(matchingSpComp?.quantity || 1);
        const calcOrderQty = Math.max(1, Math.round(Number(firstMatch.quantity || 1) / perUnit));

        // Calculate total price from all component items
        const totalPrice = items.reduce((sum: number, oi: any) => {
            return sum + (Number(oi.quotationUnitPrice ?? oi.unitPrice ?? oi.rate ?? 0) * Number(oi.quantity || 0));
        }, 0);
        const reconstructedUnitPrice = calcOrderQty > 0 ? (totalPrice / calcOrderQty) : 0;

        const components: ComponentItem[] = spComps.map((c: any) => {
            const compPerUnit = Number(c.quantity || 1);
            const oi = items.find(
                item => String(item.productId) === String(c.componentProductId)
            );
            return {
                componentProductId: String(c.componentProductId),
                productName: c.componentProduct?.productName || c.componentProduct?.productCode || String(c.componentProductId),
                perUnit: compPerUnit,
                included: Boolean(oi),
                quantity: oi ? String(oi.quantity) : String(compPerUnit * calcOrderQty),
            };
        });

        result.push({
            salesProductId: spIdStr,
            orderQuantity: String(calcOrderQty),
            unit: "Pcs.",
            unitPrice: reconstructedUnitPrice > 0 ? reconstructedUnitPrice.toFixed(2) : ((items[0]?.unitPrice ?? items[0]?.rate) != null ? Number(items[0]?.unitPrice ?? items[0]?.rate).toFixed(2) : "0.00"),
            components,
        });
    });

    // Fallback for items without salesProductId (legacy data)
    const remainingItems = [...ungroupedItems, ...orderItems.filter(oi => !processedOrderItemIds.has(oi.id || oi.productId) && !oi.salesProductId)];

    salesProducts.forEach(sp => {
        const spComps = (sp?.components || []).filter(
            (comp: any) => comp.componentProduct?.productType === "SALES_PRODUCTION"
        );

        const matchingOrderItems = remainingItems.filter(oi =>
            !processedOrderItemIds.has(oi.id || oi.productId) &&
            spComps.some((c: any) => String(c.componentProductId) === String(oi.productId))
        );

        if (matchingOrderItems.length > 0) {
            matchingOrderItems.forEach(oi => processedOrderItemIds.add(oi.id || oi.productId));

            const firstMatch = matchingOrderItems[0];
            const matchingSpComp = spComps.find(
                (c: any) => String(c.componentProductId) === String(firstMatch.productId)
            );
            const perUnit = Number(matchingSpComp?.quantity || 1);
            const calcOrderQty = Math.max(1, Math.round(Number(firstMatch.quantity || 1) / perUnit));

            const totalPrice = matchingOrderItems.reduce((sum: number, oi: any) => {
                return sum + (Number(oi.quotationUnitPrice ?? oi.unitPrice ?? oi.rate ?? 0) * Number(oi.quantity || 0));
            }, 0);
            const reconstructedUnitPrice = calcOrderQty > 0 ? (totalPrice / calcOrderQty) : 0;

            const components: ComponentItem[] = spComps.map((c: any) => {
                const compPerUnit = Number(c.quantity || 1);
                const oi = matchingOrderItems.find(
                    item => String(item.productId) === String(c.componentProductId)
                );
                return {
                    componentProductId: String(c.componentProductId),
                    productName: c.componentProduct?.productName || c.componentProduct?.productCode || String(c.componentProductId),
                    perUnit: compPerUnit,
                    included: Boolean(oi),
                    quantity: oi ? String(oi.quantity) : String(compPerUnit * calcOrderQty),
                };
            });

            result.push({
                salesProductId: String(sp.id),
                orderQuantity: String(calcOrderQty),
                unit: "Pcs.",
                unitPrice: reconstructedUnitPrice > 0 ? reconstructedUnitPrice.toFixed(2) : "0.00",
                components,
            });
        }
    });

    return result.length > 0 ? result : [{ salesProductId: "", orderQuantity: "", unit: "Pcs.", unitPrice: "", components: [] }];
}

// ─── Expanded Row Content ─────────────────────────────────────────────────────

const ExpandedComponents: React.FC<{
    index: number;
    control: any;
    setValue: any;
    salesProducts: any[];
    customerGradeName?: string;
    customerTypeName?: string;
}> = ({ index, control, setValue, salesProducts, customerGradeName, customerTypeName }) => {
    const itemValue = useWatch({ control, name: `items.${index}` });
    const components: ComponentItem[] = itemValue?.components || [];
    const selectedSp = salesProducts.find(s => String(s.id) === itemValue?.salesProductId);

    const toggleIncluded = (compIdx: number) => {
        const updated = components.map((c, i) =>
            i === compIdx ? { ...c, included: !c.included } : c
        );
        setValue(`items.${index}.components`, updated, { shouldDirty: true });
        if (selectedSp) {
            const updatedUnitPrice = computeSalesProductUnitPriceForComponents(
                selectedSp,
                updated,
                customerGradeName,
                customerTypeName
            );
            setValue(`items.${index}.unitPrice`, updatedUnitPrice.toFixed(2), {
                shouldValidate: true,
                shouldDirty: true,
            });
        }
    };

    if (components.length === 0) return null;

    return (
        <div className="px-4 py-2">
            <div className="ml-6 rounded-md border border-line-soft overflow-hidden">
                <div className="grid grid-cols-[auto_1fr_auto_80px_80px_80px] gap-2 px-3 py-1.5 bg-card-2 border-b border-line-soft">
                    <div className="w-4" />
                    <span className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider">Component Product</span>
                    <span className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider text-center w-12">Per Unit</span>
                    <span className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider text-right">Price (₹)</span>
                    <span className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider text-center">Live Stock</span>
                    <span className="text-[10px] font-bold text-ink-subtle uppercase tracking-wider text-center">Qty</span>
                </div>
                {components.map((comp, compIdx) => {
                    const spComp = selectedSp?.components?.find((c: any) => String(c.componentProductId) === String(comp.componentProductId));
                    const compStock = spComp ? getComponentProductStock(spComp.componentProduct) : null;
                    const compPrice = spComp ? getGradeRateForProduct(spComp.componentProduct, customerGradeName, customerTypeName) : null;
                    return (
                        <div
                            key={comp.componentProductId}
                            className={`grid grid-cols-[auto_1fr_auto_80px_80px_80px] gap-2 items-center px-3 py-1.5 border-b border-line-soft last:border-b-0 ${comp.included ? "bg-card" : "bg-card-2 opacity-60"}`}
                        >
                            <input type="checkbox" checked={comp.included} onChange={() => toggleIncluded(compIdx)} className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer" />
                            <span className={`text-xs ${comp.included ? "text-ink font-medium" : "line-through text-ink-subtle"}`}>{comp.productName}</span>
                            <span className="text-[11px] text-ink-subtle text-center w-12">×{comp.perUnit}</span>
                            <span className={`text-xs font-medium text-right ${comp.included ? "text-ink" : "line-through text-ink-subtle"}`}>
                                {compPrice != null ? compPrice.toFixed(2) : "—"}
                            </span>
                            <span className="text-xs font-semibold text-center text-ink-subtle">{compStock != null ? `${compStock} pcs` : "—"}</span>
                            <span className="text-xs text-ink font-medium text-center">{comp.quantity}</span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

// ─── Main Form Component ──────────────────────────────────────────────────────

const SalesOrderForm: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { id: routeId } = useParams<{ id?: string }>();
    const { can } = usePermission();
    const targetId = routeId ? Number(routeId) : null;
    const isEditMode = Boolean(targetId);
    const [savedOrderId, setSavedOrderId] = useState<number | null>(null);
    const activeOrderId = targetId || savedOrderId;

    // Zero-loading Edit: list page navigates with `state: item`, so we can
    // pre-fill the scalar fields (customer, orderNo, date, source, narration)
    // instantly on mount — no network wait. The items array still needs
    // salesProducts to reconstruct, so the useEffect below handles that
    // and does the final full `reset()` once both are available.
    const preloadedOrder = (location.state && typeof location.state === "object")
        ? (location.state as any)
        : null;

    const { customers, loadCustomers } = useCustomers();
    const { employees, loadEmployees } = useEmployees();
    const { roles, loadRoles } = useRoles();
    const [selectedRoleId, setSelectedRoleId] = useState<string>("");

    const company = useAppSelector((state) => state.company.data);
    const [showEstimateModal, setShowEstimateModal] = useState(false);
    const [showPrintOptionsModal, setShowPrintOptionsModal] = useState(false);
    const [printShowAmount, setPrintShowAmount] = useState(true);
    const [estimateOrderForPdf, setEstimateOrderForPdf] = useState<any | null>(null);
    const [draftRemarks, setDraftRemarks] = useState<Record<string | number, string>>({});
    const [generatingPdf, setGeneratingPdf] = useState(false);
    const printOptionsDialogRef = useRef<HTMLDivElement>(null);
    const withAmountBtnRef = useRef<HTMLButtonElement>(null);
    const withoutAmountBtnRef = useRef<HTMLButtonElement>(null);
    const estimateDialogRef = useRef<HTMLDivElement>(null);

    const [salesProducts, setSalesProducts] = useState<any[]>([]);
    const [expandedItemIndex, setExpandedItemIndex] = useState<number | null>(null);
    const [companyState, setCompanyState] = useState<string>("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const justResetRef = React.useRef(false);
    const editValuesRef = React.useRef<SalesOrderFormValues | null>(null);

    const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
    const formRef = useRef<HTMLFormElement>(null);
    const handleSaveRef = useRef<() => void>(() => {});
    const handleF2Ref = useRef<() => void>(() => {});
    const f2SavedRef = useRef(false);
    const lastF2TriggerRef = useRef(0);
    const isDirtyRef = useRef(false);
    const saveConfirmOpenRef = useRef(false);
    const lastFocusedRef = useRef<HTMLElement | null>(null);

    // Derive an initial form-values snapshot from the router-state preload.
    // Items are left as a placeholder because reconstructing them requires
    // salesProducts (loaded async) — the useEffect below fills them in.
    const initialFormValues: SalesOrderFormValues = React.useMemo(() => {
        if (!isEditMode || !preloadedOrder) return defaultValues;
        return {
            id: preloadedOrder.id,
            orderNo: preloadedOrder.orderNo || "",
            orderDate: preloadedOrder.orderDate ? String(preloadedOrder.orderDate).split("T")[0] : today,
            customerId: preloadedOrder.customerId != null ? String(preloadedOrder.customerId) : "",
            mobile: preloadedOrder.mobile || "",
            orderSource: preloadedOrder.orderSource || "",
            sourceEmployeeId: preloadedOrder.sourceEmployeeId != null ? String(preloadedOrder.sourceEmployeeId) : null,
            referredByCustomerId: preloadedOrder.referredByCustomerId || null,
            referredByName: preloadedOrder.referredByName || null,
            narration: preloadedOrder.narration || preloadedOrder.remarks || preloadedOrder.internalNotes || "",
            items: [{ salesProductId: "", orderQuantity: "1", components: [] }],
            isInterState: Boolean(preloadedOrder.isInterState),
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const {
        control,
        handleSubmit,
        watch,
        setValue,
        getValues,
        reset,
        formState: { errors, isDirty },
    } = useForm<SalesOrderFormValues>({
        resolver: zodResolver(salesOrderSchema),
        defaultValues: initialFormValues,
    });

    const { fields, append, remove } = useFieldArray({ control, name: "items" });

    useEffect(() => { isDirtyRef.current = isDirty; }, [isDirty]);
    useEffect(() => { saveConfirmOpenRef.current = saveConfirmOpen; }, [saveConfirmOpen]);

    // Ref to remember blocker's proceed()/reset() from the current block-attempt
    // so the existing discard modal can drive them from its buttons.
    const proceedRef = useRef<(() => void) | null>(null);
    const resetRef = useRef<(() => void) | null>(null);
    useDirtyNavGuard(isDirty, (proceed, reset) => {
      proceedRef.current = proceed;
      resetRef.current = reset;
      setSaveConfirmOpen(true);
    });

    const handleResume = useCallback(() => {
        setSaveConfirmOpen(false);
        if (resetRef.current) {
            const r = resetRef.current;
            proceedRef.current = null;
            resetRef.current = null;
            r();
        }
        setTimeout(() => lastFocusedRef.current?.focus(), 50);
    }, []);

    const handleDiscard = useCallback(() => {
        setSaveConfirmOpen(false);
        if (proceedRef.current) {
            const p = proceedRef.current;
            proceedRef.current = null;
            resetRef.current = null;
            p();
            return;
        }
        discardAndLeave(() => triggerSafeBack());
    }, [navigate]);

    useFormShortcuts({ onSave: () => handleF2Ref.current() });

    const handleFormKeyDown = useFormKeyboardNav(formRef);

    const handleCreateInvoiceNavigate = useCallback(() => {
        if (!activeOrderId) {
            toast.error("Please save the sales order first before creating an invoice.");
            return;
        }
        if (preloadedOrder?.status === "INVOICED") {
            salesInvoiceService.fetchAll({ salesOrderId: activeOrderId })
                .then((res: any) => {
                    const invoices = res.data || res;
                    if (invoices && invoices.length > 0) {
                        navigate(`/sales-invoices/edit/${invoices[0].id}`);
                    } else {
                        navigate("/sales-invoices/create", { state: { preselectedOrderId: String(activeOrderId) } });
                    }
                })
                .catch(() => {
                    navigate("/sales-invoices/create", { state: { preselectedOrderId: String(activeOrderId) } });
                });
        } else {
            navigate("/sales-invoices/create", { state: { preselectedOrderId: String(activeOrderId) } });
        }
    }, [activeOrderId, preloadedOrder, navigate]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                if (showPrintOptionsModal) {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowPrintOptionsModal(false);
                    return;
                }
                if (showEstimateModal) {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowEstimateModal(false);
                    return;
                }
                if (saveConfirmOpenRef.current) return;
                if (document.querySelector("[data-select-portal], [data-dropdown-open='true'], [role='dialog']:not([aria-hidden='true'])")) return;
                e.preventDefault();
                e.stopPropagation();
                if (isDirtyRef.current) {
                    lastFocusedRef.current = document.activeElement as HTMLElement;
                    setSaveConfirmOpen(true);
                } else {
                    triggerSafeBack();
                }
            } else if (e.key === "F6") {
                e.preventDefault();
                e.stopPropagation();
                handleCreateInvoiceNavigate();
            }
        };
        document.addEventListener("keydown", handleKeyDown, true);
        return () => document.removeEventListener("keydown", handleKeyDown, true);
    }, [navigate, handleCreateInvoiceNavigate, showEstimateModal, showPrintOptionsModal]);

    // Keyboard navigation inside Print / PDF Options modal (With Amount <-> Without Amount)
    useEffect(() => {
        if (!showPrintOptionsModal) return;
        const timer = setTimeout(() => {
            withAmountBtnRef.current?.focus();
        }, 40);

        const handleModalKeys = (e: KeyboardEvent) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "Tab") {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                if (e.key === "Tab") {
                    const btns = Array.from(printOptionsDialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? []);
                    if (btns.length === 0) return;
                    const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
                    const nextIdx = e.shiftKey
                        ? (idx <= 0 ? btns.length - 1 : idx - 1)
                        : (idx === -1 || idx >= btns.length - 1 ? 0 : idx + 1);
                    btns[nextIdx].focus();
                    return;
                }
                const active = document.activeElement;
                if (active === withAmountBtnRef.current) {
                    withoutAmountBtnRef.current?.focus();
                } else {
                    withAmountBtnRef.current?.focus();
                }
                return;
            }
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                const active = document.activeElement as HTMLElement | null;
                if (active && printOptionsDialogRef.current?.contains(active) && active.tagName === "BUTTON") {
                    (active as HTMLButtonElement).click();
                } else {
                    withAmountBtnRef.current?.click();
                }
            }
        };

        window.addEventListener("keydown", handleModalKeys, true);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("keydown", handleModalKeys, true);
        };
    }, [showPrintOptionsModal]);

    // Keyboard navigation inside Sales Order Confirmation preview modal
    useEffect(() => {
        if (!showEstimateModal) return;
        const timer = setTimeout(() => {
            const firstRemark = estimateDialogRef.current?.querySelector<HTMLInputElement>("[data-remark-input]");
            if (firstRemark) {
                firstRemark.focus();
                firstRemark.select();
            } else {
                const printBtn = estimateDialogRef.current?.querySelector<HTMLButtonElement>("[data-estimate-print-btn]");
                printBtn?.focus();
            }
        }, 50);

        const handleEstimateKeys = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
                return;
            }
            if (e.key === "ArrowUp") {
                const remarkInputs = Array.from(
                    estimateDialogRef.current?.querySelectorAll<HTMLInputElement>("[data-remark-input]") ?? []
                );
                if (remarkInputs.length > 0) {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    const lastRemark = remarkInputs[remarkInputs.length - 1];
                    lastRemark.focus();
                    lastRemark.select();
                }
                return;
            }
            if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Tab") {
                const btns = Array.from(estimateDialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? []);
                if (btns.length === 0) return;
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
                const prev = e.key === "ArrowLeft" || (e.key === "Tab" && e.shiftKey);
                const nextIdx = prev
                    ? (idx <= 0 ? btns.length - 1 : idx - 1)
                    : (idx === -1 || idx >= btns.length - 1 ? 0 : idx + 1);
                btns[nextIdx].focus();
            } else if (e.key === "Enter" || e.key === " ") {
                const active = document.activeElement as HTMLElement | null;
                if (active && estimateDialogRef.current?.contains(active) && active.tagName === "BUTTON") {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    (active as HTMLButtonElement).click();
                }
            }
        };

        window.addEventListener("keydown", handleEstimateKeys, true);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("keydown", handleEstimateKeys, true);
        };
    }, [showEstimateModal]);

    // ─── Load company info for inter-state ───────────────────────────
    useEffect(() => {
        companyService.getCompany()
            .then(c => setCompanyState(c?.state || ""))
            .catch(() => setCompanyState(""));
    }, []);

    // ─── Load sales products & order data ────────────────────────────
    useEffect(() => {
        let isMounted = true;

        const buildEditValues = (orderData: any, activeProducts: any[]): SalesOrderFormValues => ({
            id: orderData.id,
            orderNo: orderData.orderNo || "",
            orderDate: orderData.orderDate ? String(orderData.orderDate).split("T")[0] : today,
            customerId: orderData.customerId != null ? String(orderData.customerId) : "",
            mobile: orderData.mobile || "",
            orderSource: orderData.orderSource || "",
            sourceEmployeeId: orderData.sourceEmployeeId != null ? String(orderData.sourceEmployeeId) : null,
            referredByCustomerId: orderData.referredByCustomerId || null,
            referredByName: orderData.referredByName || null,
            narration: orderData.narration || orderData.remarks || orderData.internalNotes || "",
            items: reconstructFormItems(orderData.items || [], activeProducts),
            isInterState: Boolean(orderData.isInterState),
        });

        const loadData = async () => {
            try {
                const productsData = await salesProductService.fetchAll();
                const activeProducts = Array.isArray(productsData) ? productsData.filter((sp: any) => sp.isActive !== false) : [];
                if (isMounted) setSalesProducts(activeProducts);

                if (targetId) {
                    // Zero-loading path: if the list navigated us here with the
                    // full order in router state AND it already carries items,
                    // reset the form INSTANTLY with those items. Then still
                    // fetch fresh data in the background to reconcile any
                    // server-side changes since the list was loaded.
                    if (preloadedOrder && Array.isArray(preloadedOrder.items) && preloadedOrder.items.length > 0) {
                        const initialEdit = buildEditValues(preloadedOrder, activeProducts);
                        editValuesRef.current = initialEdit;
                        justResetRef.current = true;
                        reset(initialEdit);
                    }

                    const orderData = await salesOrderService.fetchById(targetId);
                    if (!isMounted) return;

                    const editValues = buildEditValues(orderData, activeProducts);
                    editValuesRef.current = editValues;
                    justResetRef.current = true;
                    reset(editValues);
                } else {
                    reset(defaultValues);
                    try {
                        const nextCode = await salesOrderService.getNextOrderNo();
                        if (isMounted && nextCode) {
                            setValue("orderNo", nextCode);
                        }
                    } catch {
                        // next order number fetch failed — form will remain with empty orderNo
                    }
                }
            } catch {
                // order load failed — navigate back handled by toast in the caller
            }
        };

        loadData();

        return () => {
            isMounted = false;
        };
    }, [targetId, reset, setValue, preloadedOrder]);

    // ─── Load on mount ───────────────────────────────────────────────
    useEffect(() => {
        loadCustomers({ limit: 1000 });
        if (can("employees.view")) loadEmployees({ limit: 500, status: "active" });
        loadRoles(1, 500);
    }, [loadCustomers, loadEmployees, loadRoles, can]);

    // ─── Auto-focus Order Items table in Edit Mode ───────────────────
    useEffect(() => {
        if (!isEditMode) return;
        const timer = setTimeout(() => {
            const tableFirstCell = formRef.current?.querySelector<HTMLElement>(
                '[data-busy-table] [data-r="0"][data-c="0"] [tabindex="0"], [data-busy-table] [data-r="0"][data-c="0"] input, [data-busy-table] [data-r="0"][data-c="0"]'
            );
            if (tableFirstCell) {
                tableFirstCell.focus();
            }
        }, 250);
        return () => clearTimeout(timer);
    }, [isEditMode, salesProducts.length, targetId]);

    // ─── Options ─────────────────────────────────────────────────────
    const customerOptions = useMemo(() =>
        customers.map(d => ({
            value: String(d.id),
            label: d.displayName || d.firmName || String(d.id),
        })),
        [customers]
    );

    const customerAutocompleteOptions = useMemo(() =>
        customers.map(d => {
            const name = d.displayName || d.firmName;
            const group = d.customerType?.name || "—";
            const grade = d.customerGrade?.name || "—";
            const bal = Number(d.balanceAmount ?? d.netBalance ?? d.openingBalance ?? 0);
            const bType = (d.balanceType || d.openingBalanceType || "").toString().toUpperCase();
            const isDr = bType.startsWith("D");
            const balLabel = `₹${bal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${isDr ? "Dr" : bType.startsWith("C") ? "Cr" : "—"}`;

            return {
                value: String(d.id),
                label: name,
                selectedLabel: `${name} · ${group} · ${grade} · ${balLabel}`,
                info: (
                    <div className="flex items-center gap-3 text-[11px]">
                        <span className="text-ink-subtle">{group}</span>
                        <span className="text-ink-subtle">{grade}</span>
                        <span className={`font-semibold ${isDr ? "text-rose-500" : "text-emerald-500"}`}>{balLabel}</span>
                    </div>
                ),
            };
        }),
        [customers]
    );

    const salesProductOptions = useMemo(() =>
        salesProducts.map(sp => {
            const liveStock = computeSalesProductLiveStock(sp);
            const name = sp.salesProductName || sp.salesProductCode;
            const badge = (
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                    liveStock > 0
                        ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                        : "bg-rose-500/10 text-rose-600 border border-rose-500/20"
                }`}>
                    {liveStock} pcs
                </span>
            );
            return {
                value: String(sp.id),
                selectedLabel: name,
                badge,
                label: (
                    <div className="flex items-center justify-between w-full gap-2">
                        <span className="truncate">{name}</span>
                        {badge}
                    </div>
                ),
            };
        }),
        [salesProducts]
    );

    const roleOptions = useMemo(() => [
        { value: "", label: "All Roles" },
        ...roles.map((r: any) => ({
            value: String(r.id),
            label: r.name,
        }))
    ], [roles]);

    const selectedSourceEmployeeId = watch("sourceEmployeeId");
    const employeeOptions = useMemo(() => {
        let filtered = employees.filter((e: any) =>
            e.status === "active" || (selectedSourceEmployeeId && String(e.id) === String(selectedSourceEmployeeId))
        );

        if (selectedRoleId) {
            filtered = filtered.filter((e: any) => {
                const empRoleId = getEmployeeRoleId(e);
                return empRoleId === selectedRoleId || (selectedSourceEmployeeId && String(e.id) === String(selectedSourceEmployeeId));
            });
        }

        return filtered.map((e: any) => ({
            value: String(e.id),
            label: e.fullName || e.name || e.empName || e.empCode || `Employee #${e.id}`,
        }));
    }, [employees, selectedRoleId, selectedSourceEmployeeId]);



    // ─── Watched fields ──────────────────────────────────────────────
    const selectedCustomerId = watch("customerId");
    const orderSource = watch("orderSource");

    const selectedCustomer = useMemo(() =>
        customers.find(c => String(c.id) === selectedCustomerId) || null,
        [selectedCustomerId, customers]
    );

    const customerGradeName = selectedCustomer?.customerGrade?.name || (selectedCustomer as any)?.gradeName || "";
    const customerTypeName = selectedCustomer?.customerType?.name || (selectedCustomer as any)?.typeName || "";

    const watchedOrderItems = useWatch({ control, name: "items" });
    const orderGrandTotal = useMemo(
        () => (watchedOrderItems || []).reduce((s: number, it: any) => s + ((Number(it?.orderQuantity) || 0) * (Number(it?.unitPrice) || 0)), 0),
        [watchedOrderItems]
    );
    const limitExceeded = useMemo(
        () => checkCustomerCreditLimit(selectedCustomer, orderGrandTotal),
        [selectedCustomer, orderGrandTotal]
    );

    const mobileOptions = useMemo(() => {
        if (!selectedCustomer) return [];
        const mobile = selectedCustomer.mobile;
        if (Array.isArray(mobile)) {
            return mobile.map((m: any) => ({ value: m.number, label: `${m.label || "Mobile"}: ${m.number}`, selectedLabel: m.number }));
        } else if (typeof mobile === "string" && mobile.trim()) {
            return [{ value: mobile, label: `Primary: ${mobile}`, selectedLabel: mobile }];
        }
        return [];
    }, [selectedCustomer]);

    useEffect(() => {
        if (isEditMode) return;
        if (mobileOptions.length > 0) {
            const cur = watch("mobile");
            if (!cur || !mobileOptions.some(o => o.value === cur)) {
                setValue("mobile", mobileOptions[0].value, { shouldValidate: true });
            }
        } else {
            setValue("mobile", "", { shouldValidate: true });
        }
    }, [mobileOptions, setValue, isEditMode, watch]);

    // ─── Clear source sub-fields when orderSource changes ───────────
    useEffect(() => {
        if (justResetRef.current) { justResetRef.current = false; return; }
        if (!ORDER_SOURCE_NEEDS_EMPLOYEE.includes(orderSource ?? "")) {
            setValue("sourceEmployeeId", null, { shouldValidate: false });
            setSelectedRoleId("");
        }
        if (!ORDER_SOURCE_NEEDS_REFERRAL.includes(orderSource ?? "")) {
            setValue("referredByCustomerId", null, { shouldValidate: false });
        }
        if (!ORDER_SOURCE_NEEDS_REFERRAL.includes(orderSource ?? "") && !ORDER_SOURCE_NEEDS_DEALER.includes(orderSource ?? "")) {
            setValue("referredByName", null, { shouldValidate: false });
        }
    }, [orderSource, setValue]);

    // ─── Inter-state calc ────────────────────────────────────────────
    const computedIsInterState = useMemo(() => {
        const custBillingState = selectedCustomer?.billingState;
        if (!companyState || !custBillingState) return false;
        return companyState.toLowerCase().trim() !== custBillingState.toLowerCase().trim();
    }, [companyState, selectedCustomer]);

    useEffect(() => {
        setValue("isInterState", computedIsInterState, { shouldValidate: true });
    }, [computedIsInterState, setValue]);

    // ─── Autocomplete options for Excel-style cell ─────────────────
    const watchedItems = watch("items");
    const autocompleteOptions: AutocompleteOption[] = useMemo(() =>
        salesProducts.map(sp => {
            const stock = computeSalesProductLiveStock(sp);
            return {
                value: String(sp.id),
                label: sp.salesProductName || sp.salesProductCode || String(sp.id),
                info: (
                    <span className={`text-[11px] font-semibold ${stock > 0 ? "text-emerald-500" : "text-rose-500"}`}>
                        {stock} pcs
                    </span>
                ),
            };
        }),
        [salesProducts]
    );

    // ─── Helper: compute sales product unit price from component rates (with customer grade/type) or product rate ───
    const computeSalesProductUnitPrice = useCallback((sp: any, gradeName?: string, typeName?: string): number => {
        return computeSalesProductUnitPriceForComponents(sp, undefined, gradeName, typeName);
    }, []);

    // Re-evaluate item unit prices when customer changes (grade rates may differ)
    const prevCustomerIdRef = useRef<string | null>(null);
    useEffect(() => {
        if (prevCustomerIdRef.current === null) {
            prevCustomerIdRef.current = selectedCustomerId;
            return;
        }
        if (prevCustomerIdRef.current === selectedCustomerId) return;
        prevCustomerIdRef.current = selectedCustomerId;

        const currentItems = getValues("items") || [];
        if (currentItems.length === 0) return;

        currentItems.forEach((item, idx) => {
            if (!item?.salesProductId) return;
            const sp = salesProducts.find(s => String(s.id) === String(item.salesProductId));
            if (sp) {
                const autoPrice = computeSalesProductUnitPriceForComponents(
                    sp,
                    item.components,
                    customerGradeName,
                    customerTypeName
                );
                if (autoPrice > 0 || (item.components?.length && item.components.every(c => !c.included))) {
                    setValue(`items.${idx}.unitPrice`, autoPrice.toFixed(2));
                }
            }
        });
    }, [selectedCustomerId, customerGradeName, customerTypeName, salesProducts, setValue, getValues]);

    // ─── Order item columns for BusyItemsTable ────────────────────
    const orderItemColumns: BusyColumn<any>[] = useMemo(() => [
        {
            key: "salesProductId",
            header: "Item",
            width: "1fr",
            render: (_row: any, index: number) => {
                const itemValue = watchedItems?.[index];
                const allItems = watchedItems || [];
                const selectedInOtherRows = new Set(
                    allItems.filter((_: any, i: number) => i !== index).map((item: any) => String(item?.salesProductId)).filter(Boolean)
                );
                const opts = autocompleteOptions.map(o => ({
                    ...o,
                    disabled: selectedInOtherRows.has(o.value),
                }));
                return (
                    // Wrapper opts this cell into "Enter opens the options dropdown" — without it the
                    // table intercepts Enter to move to the next cell. display:contents keeps layout intact.
                    <div style={{ display: "contents" }} data-enter-opens-autocomplete="true">
                        <AutocompleteInput
                            inline
                            showOnlyOnSearch
                            dataNavDefault={isEditMode && index === 0}
                            name={`items.${index}.salesProductId`}
                            value={itemValue?.salesProductId || ""}
                            options={opts}
                            placeholder="Type to search..."
                            error={(errors.items as any)?.[index]?.salesProductId?.message}
                            onChange={(spId) => {
                                const sp = salesProducts.find(s => String(s.id) === spId);
                                setValue(`items.${index}.salesProductId`, spId);
                                setValue(`items.${index}.orderQuantity`, spId ? "0" : "");
                                const autoPrice = sp ? computeSalesProductUnitPrice(sp, customerGradeName, customerTypeName) : 0;
                                setValue(`items.${index}.unitPrice`, autoPrice > 0 ? autoPrice.toFixed(2) : (sp?.rate ? Number(sp.rate).toFixed(2) : ""));
                                setValue(`items.${index}.components`, sp ? buildComponents(sp, 0) : []);
                                // Auto-focus Qty cell so user can type quantity immediately
                                setTimeout(() => {
                                    const qtyCell = document.querySelector(`[data-r="${index}"][data-c="1"]`) as HTMLElement | null;
                                    const qtyInput = qtyCell?.querySelector("input") as HTMLInputElement | null;
                                    if (qtyInput) { qtyInput.focus(); qtyInput.select(); }
                                }, 50);
                            }}
                        />
                    </div>
                );
            },
        },
        {
            key: "orderQuantity",
            header: "Qty",
            width: "80px",
            align: "center" as const,
            render: (_row: any, index: number) => {
                const itemValue = watchedItems?.[index];
                const orderQty = itemValue?.orderQuantity ?? "";
                return (
                    <input
                        type="text"
                        inputMode="numeric"
                        value={orderQty}
                        onChange={e => {
                            const raw = e.target.value.replace(/[^0-9]/g, "");
                            const qty = raw || "";
                            setValue(`items.${index}.orderQuantity`, qty);
                            const numQty = Number(qty) || 0;
                            const comps = itemValue?.components || [];
                            const updated = comps.map((c: any) => ({ ...c, quantity: String(c.perUnit * numQty) }));
                            setValue(`items.${index}.components`, updated);
                        }}
                        placeholder="0"
                        className="w-full bg-transparent text-[13px] text-ink text-center outline-none border-none p-0 h-full"
                    />
                );
            },
        },
        {
            key: "unitPrice",
            header: "Price (₹)",
            width: "100px",
            align: "right" as const,
            render: (_row: any, index: number) => {
                const itemValue = watchedItems?.[index];
                return (
                    <input
                        type="text"
                        inputMode="decimal"
                        value={itemValue?.unitPrice ?? ""}
                        onChange={(e) => setValue(`items.${index}.unitPrice`, e.target.value.replace(/[^0-9.]/g, ""))}
                        onBlur={formatAmountOnBlur((v) => setValue(`items.${index}.unitPrice`, v))}
                        className="w-full bg-transparent text-[13px] text-ink text-right outline-none border-none p-0 h-full"
                        placeholder="0.00"
                    />
                );
            },
        },
        {
            key: "amount",
            header: "Amount (₹)",
            width: "110px",
            align: "right" as const,
            render: (_row: any, index: number) => {
                const itemValue = watchedItems?.[index];
                if (!itemValue) return null;
                const orderQty = Number(itemValue.orderQuantity) || 0;
                const unitPrice = Number(itemValue.unitPrice) || 0;
                const subtotal = orderQty * unitPrice;
                const displayTotal = subtotal > 0 ? subtotal.toFixed(2) : "";
                return (
                    <input
                        type="text"
                        inputMode="decimal"
                        value={displayTotal}
                        onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9.]/g, "");
                            const newAmount = Number(val) || 0;
                            const qty = Number(itemValue.orderQuantity) || 1;
                            const newPrice = qty > 0 ? newAmount / qty : 0;
                            setValue(`items.${index}.unitPrice`, newPrice > 0 ? (val.endsWith(".") ? newPrice.toString() : String(newPrice)) : "");
                        }}
                        onBlur={formatAmountOnBlur((formattedAmount) => {
                            const newAmount = Number(formattedAmount) || 0;
                            const qty = Number(itemValue.orderQuantity) || 1;
                            const newPrice = qty > 0 ? (newAmount / qty).toFixed(2) : "0.00";
                            setValue(`items.${index}.unitPrice`, newPrice);
                        })}
                        className="w-full bg-transparent text-[13px] text-emerald-500 font-bold text-right outline-none border-none p-0 h-full"
                        placeholder="0.00"
                    />
                );
            },
        },
    ], [watchedItems, autocompleteOptions, salesProducts, errors.items, setValue, computeSalesProductUnitPrice, customerGradeName, customerTypeName, isEditMode]);

    // ─── Remove empty rows before submit ───────────────────────────
    const cleanEmptyRows = useCallback(() => {
        const currentItems = getValues("items");
        const emptyIndices = currentItems
            .map((item, i) => (!item.salesProductId ? i : -1))
            .filter(i => i >= 0)
            .reverse();
        emptyIndices.forEach(i => remove(i));
        if (currentItems.length === emptyIndices.length) {
            append({ salesProductId: "", orderQuantity: "", unit: "Pcs.", unitPrice: "", components: [] });
        }
    }, [getValues, remove, append]);

    // ─── Submit ──────────────────────────────────────────────────────
    const onSubmit = async (data: SalesOrderFormValues, action: "draft" | "quotation" | "order", options?: { preserveForm?: boolean }) => {
        if (action !== "quotation" && limitExceeded !== false) {
            toast.error(`${limitExceeded.message} Sales Order cannot be created.`);
            return;
        }
        setIsSubmitting(true);
        try {
            const expandedItems: { productId: number; quantity: number; salesProductId: number | null; unitPrice?: number }[] = [];

            data.items.forEach(item => {
                const spId = item.salesProductId ? Number(item.salesProductId) : null;
                const unitPricePerOrder = Number(item.unitPrice) || 0;
                const includedComps = (item.components || []).filter(c => c.included && Number(c.quantity) > 0);
                const sp = salesProducts.find(s => String(s.id) === item.salesProductId);
                const spComps = (sp?.components || []).filter((comp: any) => comp.componentProduct?.productType === "SALES_PRODUCTION");

                const includedCompDefs = includedComps.map(c => {
                    const def = spComps.find((comp: any) => String(comp.componentProductId) === c.componentProductId);
                    const rate = Number(def?.componentProduct?.rate ?? 0);
                    const perUnit = Number(def?.quantity || 1);
                    return { c, def, rate, perUnit, rateWeight: rate * perUnit };
                });
                const totalWeight = includedCompDefs.reduce((sum, d) => sum + d.rateWeight, 0);

                if (includedCompDefs.length > 0) {
                    includedCompDefs.forEach(({ c, perUnit, rateWeight }) => {
                        const share = totalWeight > 0 ? rateWeight / totalWeight : 1 / includedCompDefs.length;
                        const compUnitPrice = unitPricePerOrder > 0 ? (unitPricePerOrder * share) / perUnit : undefined;

                        expandedItems.push({
                            productId: Number(c.componentProductId),
                            quantity: Number(c.quantity),
                            salesProductId: spId,
                            unitPrice: compUnitPrice != null && !isNaN(compUnitPrice) ? Math.max(0, Math.round(compUnitPrice * 10000) / 10000) : undefined,
                        });
                    });
                } else if (item.salesProductId) {
                    expandedItems.push({
                        productId: Number(item.salesProductId),
                        quantity: Math.max(1, Number(item.orderQuantity) || 1),
                        salesProductId: spId,
                        unitPrice: unitPricePerOrder > 0 ? unitPricePerOrder : undefined,
                    });
                }
            });

            const mergedItems = expandedItems;

            if (mergedItems.length === 0) {
                toast.error("At least one component product must be included with a quantity > 0.");
                setIsSubmitting(false);
                return;
            }

            const payload: any = {
                orderNo: data.orderNo,
                orderDate: data.orderDate,
                customerId: data.customerId,
                mobile: data.mobile || null,
                orderSource: data.orderSource || null,
                sourceEmployeeId: ORDER_SOURCE_NEEDS_EMPLOYEE.includes(data.orderSource ?? "") && data.sourceEmployeeId
                    ? Number(data.sourceEmployeeId)
                    : null,
                referredByCustomerId: ORDER_SOURCE_NEEDS_REFERRAL.includes(data.orderSource ?? "") && data.referredByCustomerId
                    ? data.referredByCustomerId
                    : null,
                referredByName: (ORDER_SOURCE_NEEDS_REFERRAL.includes(data.orderSource ?? "") || ORDER_SOURCE_NEEDS_DEALER.includes(data.orderSource ?? ""))
                    ? (data.referredByName || null)
                    : null,
                narration: data.narration || null,
                status: action === "draft" ? "DRAFT" : "CONFIRMED",
                isInterState: data.isInterState,
                items: mergedItems,
            };

            if (activeOrderId) {
                await salesOrderService.update(activeOrderId, payload);
                toast.success("Sales Order updated successfully!");
                if (options?.preserveForm) {
                    reset(getValues(), { keepValues: true });
                    f2SavedRef.current = true;
                } else {
                    triggerSafeBack();
                }
            } else {
                const created = await salesOrderService.create(payload);
                const createdId = Number((created as any)?.id || (created as any)?.data?.id);
                if (createdId) {
                    setSavedOrderId(createdId);
                }
                toast.success(payload.status === "DRAFT" ? "Sales Order Draft created successfully!" : "Sales Order created successfully!");
                if (options?.preserveForm) {
                    reset(getValues(), { keepValues: true });
                    f2SavedRef.current = true;
                } else {
                    reset(defaultValues);
                    setExpandedItemIndex(null);
                    try {
                        const nextCode = await salesOrderService.getNextOrderNo();
                        if (nextCode) setValue("orderNo", nextCode);
                    } catch {
                        // next order number fetch failed
                    }
                    setTimeout(() => {
                        const firstInput = formRef.current?.querySelector<HTMLElement>('input:not([disabled]), [tabindex="0"]');
                        firstInput?.focus();
                    }, 50);
                }
            }
        } catch (error: any) {
            const backendMsg = error?.response?.data?.message
                || (Array.isArray(error?.response?.data?.errors) ? error.response.data.errors.map((e: any) => e.message).join(", ") : null)
                || error?.message;
            toast.error(backendMsg || "Failed to save sales order");
        } finally {
            setIsSubmitting(false);
        }
    };

    const onFormError = () => {
        toast.error("Quantity must be greater than 0");
    };

    // ─── Print / Estimate Modal Handlers ──────────────────────────
    const openEstimatePreview = useCallback((withAmount: boolean) => {
        const formValues = getValues();
        if (!formValues.customerId) {
            toast.warning("Please select a Customer first.");
            return;
        }

        const validItems = (formValues.items || []).filter(
            (item) => item.salesProductId && Number(item.orderQuantity) > 0
        );
        if (validItems.length === 0) {
            toast.warning("Please add at least one item with a quantity greater than 0.");
            return;
        }

        const cust = customers.find((c) => String(c.id) === String(formValues.customerId));
        const previewItems = validItems.map((item, idx) => {
            const sp = salesProducts.find((s) => String(s.id) === String(item.salesProductId));
            const itemId = item.salesProductId || `temp-${idx}`;
            const unitPrice = Number(item.unitPrice) || 0;
            const quantity = Number(item.orderQuantity) || 0;
            return {
                id: itemId,
                productId: item.salesProductId,
                product: {
                    productName: sp?.salesProductName || sp?.salesProductCode || "Product",
                    productCode: sp?.salesProductCode || "",
                },
                quantity,
                unit: item.unit || "Pcs.",
                rate: unitPrice,
                unitPrice: unitPrice,
                amount: quantity * unitPrice,
                remarks: draftRemarks[itemId] || "",
            };
        });

        const previewOrder = {
            orderNo: formValues.orderNo || "NEW-ORDER",
            orderDate: formValues.orderDate || today,
            customer: cust ? {
                displayName: cust.displayName,
                firmName: cust.firmName,
                phone: (cust as any).phone || "",
                mobile: formValues.mobile || (Array.isArray(cust.mobile) ? cust.mobile[0]?.number : cust.mobile),
                gstin: cust.gstin,
                billingAddressLine1: cust.billingAddressLine1,
                billingAddressLine2: (cust as any).billingAddressLine2 || "",
                billingCity: cust.billingCity,
                billingState: cust.billingState,
                billingPincode: cust.billingPincode,
            } : null,
            items: previewItems,
            remarks: formValues.narration || "",
            notes: formValues.narration || "",
        };

        setPrintShowAmount(withAmount);
        setEstimateOrderForPdf(previewOrder);
        setShowEstimateModal(true);
    }, [getValues, customers, salesProducts, draftRemarks]);

    const handleOpenPrintPreview = useCallback(() => {
        const formValues = getValues();
        if (!formValues.customerId) {
            toast.warning("Please select a Customer first.");
            return;
        }

        const validItems = (formValues.items || []).filter(
            (item) => item.salesProductId && Number(item.orderQuantity) > 0
        );
        if (validItems.length === 0) {
            toast.warning("Please add at least one item with a quantity greater than 0.");
            return;
        }

        setShowPrintOptionsModal(true);
    }, [getValues]);

    const estimateOrderWithDraftRemarks = useMemo(() => {
        if (!estimateOrderForPdf) return null;
        return {
            ...estimateOrderForPdf,
            items: (estimateOrderForPdf.items || []).map((item: any) => ({
                ...item,
                remarks: draftRemarks[item.id] !== undefined ? draftRemarks[item.id] : (item.remarks ?? ""),
            })),
        };
    }, [estimateOrderForPdf, draftRemarks]);

    const generatePdf = async (action: "view" | "download") => {
        if (!estimateOrderForPdf) return;
        setGeneratingPdf(true);
        try {
            const html2canvas = (await import("html2canvas-pro")).default;
            const { jsPDF } = await import("jspdf");

            const element = document.getElementById("pdf-estimate-section-create");
            if (!element) {
                toast.error("Estimate elements not found");
                return;
            }

            const canvas = await html2canvas(element, { scale: 3, useCORS: true });
            const imgData = canvas.toDataURL("image/png");

            const pdf = new jsPDF("p", "mm", "a4");
            const margin = 8;
            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();

            const imgWidth = pageWidth - 2 * margin;
            const imgHeight = (canvas.height * imgWidth) / canvas.width;
            const availableHeight = pageHeight - 2 * margin;

            if (imgHeight <= availableHeight) {
                pdf.addImage(imgData, "PNG", margin, margin, imgWidth, imgHeight);
            } else {
                let heightLeft = imgHeight;
                let position = margin;

                pdf.addImage(imgData, "PNG", margin, position, imgWidth, imgHeight);
                heightLeft -= availableHeight;

                while (heightLeft > 0) {
                    position -= availableHeight;
                    pdf.addPage();
                    pdf.addImage(imgData, "PNG", margin, position, imgWidth, imgHeight);
                    heightLeft -= availableHeight;
                }
            }

            if (action === "download") {
                pdf.save(`${estimateOrderForPdf?.orderNo || "sales-order"}.pdf`);
            } else {
                const pdfUrl = pdf.output("bloburl");
                window.open(pdfUrl, "_blank");
            }
        } catch {
            toast.error(`Failed to ${action} PDF`);
        } finally {
            setGeneratingPdf(false);
        }
    };

    // ─── Wire save shortcut (after cleanEmptyRows / onSubmit are defined) ──
    handleSaveRef.current = () => {
        if (!isSubmitting) {
            if (limitExceeded !== false) {
                toast.error(`${limitExceeded.message} Sales Order cannot be created.`);
                return;
            }
            cleanEmptyRows();
            handleSubmit((data) => onSubmit(data as unknown as SalesOrderFormValues, "order"), onFormError)();
        }
    };

    handleF2Ref.current = () => {
        const now = Date.now();
        if (now - lastF2TriggerRef.current < 150) return;
        lastF2TriggerRef.current = now;

        if (showPrintOptionsModal) {
            const useWithoutAmount = document.activeElement === withoutAmountBtnRef.current;
            setShowPrintOptionsModal(false);
            openEstimatePreview(!useWithoutAmount);
            return;
        }
        if (showEstimateModal) {
            const printBtn = estimateDialogRef.current?.querySelector<HTMLButtonElement>("[data-estimate-print-btn]");
            if (printBtn) {
                printBtn.click();
            } else {
                window.print();
            }
            return;
        }
        if (isSubmitting) return;
        if (f2SavedRef.current) {
            handleOpenPrintPreview();
            return;
        }
        if (limitExceeded !== false) {
            toast.error(`${limitExceeded.message} Sales Order cannot be created.`);
            return;
        }
        cleanEmptyRows();
        handleSubmit((data) => onSubmit(data as unknown as SalesOrderFormValues, "order", { preserveForm: true }), onFormError)();
    };

    // ─── Render ──────────────────────────────────────────────────────
    return (
        <>
        <div data-escape-guarded="true" className="max-w-[1400px] xl:mr-auto no-print">
            <div className="bg-card rounded-2xl shadow-sm border border-line overflow-visible">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3 border-b border-line">
                    <h2 className="text-lg font-bold text-ink flex items-start">
                        {isEditMode ? "Sales Order" : "Sales Order"}
                        <span className="text-purple-400 text-sm ml-1 mt-0.5 leading-none">*{watch("orderNo")}</span>
                    </h2>
                    <BackButton text="Back to List" />
                </div>

                <form ref={formRef} onKeyDown={handleFormKeyDown} data-escape-guarded className="px-5 py-3 space-y-3" noValidate>
                    {/* Credit limit block banner */}
                    {limitExceeded !== false && (
                        <div className="bg-red-500/10 border-l-4 border-red-500 p-2.5 rounded-md flex items-start gap-2">
                            <FaExclamationTriangle className="text-red-500 mt-0.5 flex-shrink-0 text-sm" />
                            <p className="text-red-500 text-xs font-semibold">
                                {limitExceeded.message} Sales Order cannot be created.
                            </p>
                        </div>
                    )}

                    {/* ── Main Fields ── */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1">
                        <div className="sm:col-span-2">
                            <Controller name="customerId" control={control} render={({ field }) => (
                                <AutocompleteInput horizontal label="Customer" name={field.name} value={field.value} options={customerAutocompleteOptions} required allowClear onChange={(val) => field.onChange({ target: { name: field.name, value: val } })} placeholder="Type to search customer..." disabled={isEditMode} dataNavDefault={!isEditMode} error={errors.customerId?.message} />
                            )} />
                        </div>

                        <div>
                            <Controller name="orderDate" control={control} render={({ field }) => (
                                <TextInput horizontal label="Order Date" name={field.name} type="date" value={field.value ? String(field.value).split("T")[0] : ""} onChange={field.onChange} onBlur={field.onBlur} required error={errors.orderDate?.message} />
                            )} />
                        </div>

                        <div>
                            <Controller name="mobile" control={control} render={({ field }) => (
                                <AutocompleteInput horizontal label="Mobile" name={field.name} value={field.value ?? ""} options={mobileOptions.map(o => ({ value: o.value, label: o.selectedLabel || o.label }))} allowClear onChange={(val) => field.onChange({ target: { name: field.name, value: val } })} placeholder={mobileOptions.length > 0 ? "Select Mobile" : "No mobile numbers"} disabled={!selectedCustomerId} />
                            )} />
                        </div>

                        <div>
                            <Controller name="orderSource" control={control} render={({ field }) => (
                                <AutocompleteInput horizontal label="Order Source" name={field.name} value={field.value ?? ""} options={ORDER_SOURCE_OPTIONS} required allowClear onChange={(val) => field.onChange({ target: { name: field.name, value: val } })} placeholder="Type to search..." error={errors.orderSource?.message} />
                            )} />
                        </div>

                        <div>
                            <Controller name="narration" control={control} render={({ field }) => (
                                <TextInput horizontal label="Narration" name={field.name} value={field.value ?? ""} onChange={field.onChange} onBlur={field.onBlur} placeholder="Optional notes / remarks..." error={errors.narration?.message} />
                            )} />
                        </div>

                        {/* Employee Role & Employee dropdowns — shown for SALES_PERSON, TELE_CALLING, WALK_IN, WHATSAPP */}
                        {ORDER_SOURCE_NEEDS_EMPLOYEE.includes(orderSource ?? "") && (
                            <>
                                <div>
                                    <AutocompleteInput
                                        horizontal
                                        label="Employee Role"
                                        name="employeeRoleFilter"
                                        value={selectedRoleId}
                                        options={roleOptions}
                                        allowClear
                                        onChange={(val) => {
                                            setSelectedRoleId(val);
                                            if (val && selectedSourceEmployeeId) {
                                                const emp = employees.find(e => String(e.id) === String(selectedSourceEmployeeId));
                                                const empRoleId = getEmployeeRoleId(emp);
                                                if (empRoleId && empRoleId !== val) {
                                                    setValue("sourceEmployeeId", null, { shouldValidate: true });
                                                }
                                            }
                                        }}
                                        placeholder="All Roles"
                                    />
                                </div>
                                <div>
                                    <Controller name="sourceEmployeeId" control={control} render={({ field }) => (
                                        <AutocompleteInput
                                            horizontal
                                            label="Employee"
                                            name={field.name}
                                            value={field.value ?? ""}
                                            options={employeeOptions}
                                            required
                                            allowClear
                                            onChange={(val) => {
                                                field.onChange({ target: { name: field.name, value: val || null } });
                                                if (val) {
                                                    const emp = employees.find(e => String(e.id) === String(val));
                                                    if (emp) {
                                                        const empRoleId = getEmployeeRoleId(emp);
                                                        if (empRoleId && !selectedRoleId) {
                                                            setSelectedRoleId(empRoleId);
                                                        }
                                                    }
                                                }
                                            }}
                                            placeholder="Type to search..."
                                        />
                                    )} />
                                    <Err message={errors.sourceEmployeeId?.message} />
                                </div>
                            </>
                        )}

                        {/* Customer + free-text referral — shown for REFERRAL */}
                        {ORDER_SOURCE_NEEDS_REFERRAL.includes(orderSource ?? "") && (
                            <>
                                <div>
                                    <Controller name="referredByCustomerId" control={control} render={({ field }) => (
                                        <SelectInput
                                            horizontal
                                            label="Referred By"
                                            name={field.name}
                                            value={field.value ?? ""}
                                            options={customerOptions}
                                            defaultOptionLabel="Select Customer (optional)"
                                            onChange={field.onChange}
                                            searchable
                                        />
                                    )} />
                                </div>
                                <div>
                                    <Controller name="referredByName" control={control} render={({ field }) => (
                                        <TextInput horizontal label="Referral Name" name={field.name} value={field.value ?? ""} placeholder="Or enter referral name" onChange={field.onChange} onBlur={field.onBlur} />
                                    )} />
                                    <Err message={errors.referredByName?.message} />
                                </div>
                            </>
                        )}

                        {/* Dealer / Agent name — shown for DEALER_AGENT */}
                        {ORDER_SOURCE_NEEDS_DEALER.includes(orderSource ?? "") && (
                            <div>
                                <Controller name="referredByName" control={control} render={({ field }) => (
                                    <TextInput horizontal label="Dealer / Agent" name={field.name} value={field.value ?? ""} placeholder="Enter dealer or agent name" onChange={field.onChange} onBlur={field.onBlur} required />
                                )} />
                                <Err message={errors.referredByName?.message} />
                            </div>
                        )}
                    </div>

                    {/* ── Order Items ── */}
                    <div>
                        <div className="flex justify-between items-center mb-1">
                            <span className="text-sm font-semibold text-ink">Order Items</span>
                        </div>

                        {typeof errors.items?.message === "string" && <Err message={errors.items.message} />}

                        <BusyItemsTable
                            columns={orderItemColumns}
                            rows={watchedItems?.length ? watchedItems : fields}
                            onAdd={() => append({ salesProductId: "", orderQuantity: "", unit: "Pcs.", unitPrice: "", components: [] })}
                            onRemove={(i) => remove(i)}
                            emptyRow={{ salesProductId: "", orderQuantity: "", unit: "Pcs.", unitPrice: "", components: [] }}
                            editable={preloadedOrder?.status !== "INVOICED"}
                            isRowDeletable={(_row, _index) => (watchedItems || fields).length > 1}
                            expandable
                            canExpand={(_row, i) => Boolean(watchedItems?.[i]?.salesProductId)}
                            expandedIndex={expandedItemIndex}
                            onExpandToggle={(i) => setExpandedItemIndex(expandedItemIndex === i ? null : i)}
                            renderExpandedRow={(_row, i) => (
                                <ExpandedComponents
                                    index={i}
                                    control={control}
                                    setValue={setValue}
                                    salesProducts={salesProducts}
                                    customerGradeName={customerGradeName}
                                    customerTypeName={customerTypeName}
                                />
                            )}
                            showTotals={[
                                { colKey: "orderQuantity", value: (watchedItems || []).reduce((s: number, it: any) => s + (Number(it?.orderQuantity) || 0), 0) },
                                {
                                    colKey: "amount",
                                    value: `₹${(watchedItems || []).reduce((s: number, it: any) => s + ((Number(it?.orderQuantity) || 0) * (Number(it?.unitPrice) || 0)), 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                },
                            ]}
                            visibleRows={10}
                            getFieldBeforeTable={() => {
                                const candidates = [
                                    'input[name="sourceEmployeeId"]',
                                    'input[name="employeeRoleFilter"]',
                                    'input[name="referredByCustomerId"]',
                                    'input[name="referredByName"]',
                                    'input[name="orderSource"]',
                                    'input[name="mobile"]',
                                    'input[name="customerId"]',
                                ];
                                for (const selector of candidates) {
                                    const el = document.querySelector<HTMLElement>(selector);
                                    if (el && el.offsetParent !== null && !el.hasAttribute("disabled") && !(el as any).disabled) {
                                        return el;
                                    }
                                }
                                return null;
                            }}
                            getFieldAfterTable={() => {
                                return document.querySelector('button[type="submit"]') as HTMLElement | null;
                            }}
                        />
                    </div>

                </form>

                {/* ── Actions ── */}
                <div className="flex justify-between items-center px-5 py-3 border-t border-line">
                    <div>
                        {activeOrderId && (
                            <CustomButton 
                                variant="secondary" 
                                text={preloadedOrder?.status === "INVOICED" ? "Edit Invoice (F6)" : "Create Invoice (F6)"} 
                                type="button" 
                                onClick={handleCreateInvoiceNavigate} 
                            />
                        )}
                    </div>
                    <div className="flex justify-end gap-3">
                        <CustomButton
                            text="Print"
                            icon={FaPrint}
                            variant="secondary"
                            type="button"
                            onClick={handleOpenPrintPreview}
                        />
                        {preloadedOrder?.status !== "INVOICED" && (
                            <>
                                <CustomButton text="Clear" variant="danger" onClick={() => { f2SavedRef.current = false; setSavedOrderId(null); setSelectedRoleId(""); reset(isEditMode && editValuesRef.current ? editValuesRef.current : defaultValues); }} disabled={isSubmitting} />
                                {(!activeOrderId || preloadedOrder?.status === "DRAFT") && (
                                    <CustomButton variant="secondary" text={isSubmitting ? "Saving..." : "Save as Draft"} type="button" onClick={() => { cleanEmptyRows(); handleSubmit((data) => onSubmit(data as unknown as SalesOrderFormValues, "draft"), onFormError)(); }} disabled={isSubmitting || limitExceeded !== false} />
                                )}
                                <CustomButton text={isSubmitting ? "Saving..." : "Save Order"} type="button" onClick={() => { cleanEmptyRows(); handleSubmit((data) => onSubmit(data as unknown as SalesOrderFormValues, "order", { preserveForm: true }), onFormError)(); }} disabled={isSubmitting || limitExceeded !== false} />
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>

        {/* Sales Order Estimate Modal (Preview) */}
        {showEstimateModal && (
            <>
                <style>{`
                @media print {
                    @page { size: A4 portrait; margin: 8mm; }
                    html, body {
                        background: #fff !important;
                        height: auto !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        overflow: visible !important;
                    }
                    body * {
                        visibility: hidden !important;
                    }
                    #print-only-estimate-section-create,
                    #print-only-estimate-section-create * {
                        visibility: visible !important;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    #print-only-estimate-section-create {
                        position: absolute !important;
                        top: 0 !important;
                        left: 0 !important;
                        width: 100% !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        display: block !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                        page-break-after: avoid !important;
                        break-after: avoid !important;
                    }
                    #pdf-estimate-section-create,
                    .no-print {
                        display: none !important;
                    }
                }
            `}</style>
                <div className="fixed inset-0 z-50 overflow-y-auto no-print" data-escape-guarded={true}>
                    <div
                        className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity"
                        onClick={() => setShowEstimateModal(false)}
                    />
                    <div className="flex min-h-full items-end justify-center p-4 text-center sm:items-center sm:p-0">
                        <div ref={estimateDialogRef} className="relative transform overflow-hidden rounded-2xl bg-card text-left shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-4xl">
                            {/* Header */}
                            <div className="px-6 py-4 border-b border-line-soft flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <h3 className="text-lg font-bold text-ink">
                                        Sales Order Confirmation
                                    </h3>
                                    <div className="inline-flex rounded-lg bg-card-2 p-1 border border-line-soft text-xs">
                                        <button
                                            type="button"
                                            onClick={() => setPrintShowAmount(true)}
                                            className={`px-3 py-1 rounded-md font-medium transition-all focus:outline-none focus:ring-2 focus:ring-primary/70 ${printShowAmount ? "bg-emerald-500 text-white shadow" : "text-ink-subtle hover:text-ink"}`}
                                        >
                                            With Amount
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPrintShowAmount(false)}
                                            className={`px-3 py-1 rounded-md font-medium transition-all focus:outline-none focus:ring-2 focus:ring-primary/70 ${!printShowAmount ? "bg-blue-600 text-white shadow" : "text-ink-subtle hover:text-ink"}`}
                                        >
                                            Without Amount
                                        </button>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowEstimateModal(false)}
                                    className="rounded-lg p-1 text-ink-subtle hover:bg-card-2 hover:text-ink-muted transition-colors"
                                >
                                    <FaTimes size={18} />
                                </button>
                            </div>

                            {/* Body */}
                            <div className="p-6 bg-card-2 min-h-[400px] max-h-[calc(100vh-200px)] overflow-y-auto">
                                {estimateOrderWithDraftRemarks ? (
                                    <SalesOrderDeliveryEstimate
                                        order={estimateOrderWithDraftRemarks}
                                        company={company}
                                        formatDate={formatDate}
                                        showAmount={printShowAmount}
                                        isEditable={true}
                                        itemRemarks={draftRemarks}
                                        onItemRemarksChange={(id, val) =>
                                            setDraftRemarks((prev) => ({
                                                ...prev,
                                                [id]: val,
                                            }))
                                        }
                                    />
                                ) : (
                                    <div className="text-center py-10 text-ink-subtle">
                                        No preview data available.
                                    </div>
                                )}
                            </div>

                            {/* Footer */}
                            <div className="px-6 py-4 border-t border-line-soft bg-card-2 flex items-center justify-end gap-2">
                                <div data-estimate-print-wrap className="contents">
                                    <CustomButton
                                        text="Print"
                                        icon={FaPrint}
                                        data-estimate-print-btn
                                        onClick={() => window.print()}
                                        variant="primary"
                                    />
                                </div>
                                <CustomButton
                                    text={generatingPdf ? "Downloading..." : "Download PDF"}
                                    icon={FaDownload}
                                    onClick={() => generatePdf("download")}
                                    variant="secondary"
                                    disabled={generatingPdf}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </>
        )}

        {/* Print Options Selection Modal */}
        {showPrintOptionsModal && (
            <div className="fixed inset-0 z-50 overflow-y-auto no-print" data-escape-guarded={true}>
                <div
                    className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity"
                    onClick={() => setShowPrintOptionsModal(false)}
                />
                <div className="flex min-h-full items-center justify-center p-4 text-center">
                    <div ref={printOptionsDialogRef} className="relative transform overflow-hidden rounded-2xl bg-card text-left shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-md border border-line">
                        <div className="px-6 py-4 border-b border-line-soft flex items-center justify-between">
                            <h3 className="text-base font-bold text-ink flex items-center gap-2">
                                <FaPrint className="text-blue-500" /> Print / PDF Options
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowPrintOptionsModal(false)}
                                className="rounded-lg p-1 text-ink-subtle hover:bg-card-2 hover:text-ink-muted transition-colors focus:outline-none focus:ring-2 focus:ring-primary/60"
                            >
                                <FaTimes size={16} />
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <p className="text-sm text-ink-subtle">
                                Choose whether you want to generate the estimate with or without price and amounts:
                            </p>
                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    ref={withAmountBtnRef}
                                    type="button"
                                    onClick={() => {
                                        setShowPrintOptionsModal(false);
                                        openEstimatePreview(true);
                                    }}
                                    className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-emerald-500/30 hover:border-emerald-500 bg-emerald-500/5 hover:bg-emerald-500/10 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:border-emerald-500 focus:bg-emerald-500/15 text-ink transition-all group cursor-pointer"
                                >
                                    <span className="text-2xl mb-1.5 font-bold text-emerald-500">₹</span>
                                    <span className="font-bold text-sm text-ink">With Amount</span>
                                    <span className="text-[11px] text-ink-subtle text-center mt-1">Show Price & Total</span>
                                </button>
                                <button
                                    ref={withoutAmountBtnRef}
                                    type="button"
                                    onClick={() => {
                                        setShowPrintOptionsModal(false);
                                        openEstimatePreview(false);
                                    }}
                                    className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-blue-500/30 hover:border-blue-500 bg-blue-500/5 hover:bg-blue-500/10 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-blue-500 focus:bg-blue-500/15 text-ink transition-all group cursor-pointer"
                                >
                                    <span className="text-2xl mb-1.5 font-bold text-blue-500">📄</span>
                                    <span className="font-bold text-sm text-ink">Without Amount</span>
                                    <span className="text-[11px] text-ink-subtle text-center mt-1">Items & Qty only</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        )}

        {/* Print-Only Estimate Section */}
        {estimateOrderWithDraftRemarks && (
            <div id="print-only-estimate-section-create" className="hidden print:block">
                <SalesOrderDeliveryEstimate
                    order={estimateOrderWithDraftRemarks}
                    company={company}
                    formatDate={formatDate}
                    showAmount={printShowAmount}
                />
            </div>
        )}

        {/* Off-screen section for PDF generation */}
        {estimateOrderWithDraftRemarks && (
            <div id="pdf-estimate-section-create" className="no-print" style={{ position: "absolute", left: "-9999px", top: "0", width: "794px", minHeight: "1123px", background: "white" }}>
                <SalesOrderDeliveryEstimate
                    order={estimateOrderWithDraftRemarks}
                    company={company}
                    formatDate={formatDate}
                    showAmount={printShowAmount}
                />
            </div>
        )}

        <CommonConfirmModal
            show={saveConfirmOpen}
            onHide={handleResume}
            onConfirm={() => { setSaveConfirmOpen(false); handleSaveRef.current(); }}
            onCancel={handleDiscard}
            title="Discard Changes?"
            message="Are you sure you want to leave? Any unsaved order details will be lost."
            warningText="Save to keep your changes, or Discard to leave."
            cancelText="Discard"
            cancelVariant="danger"
            confirmText="Save"
            confirmVariant="primary"
            confirmIcon={FaCheck}
            isDangerous={false}
        />
        </>
    );
};

export default SalesOrderForm;
