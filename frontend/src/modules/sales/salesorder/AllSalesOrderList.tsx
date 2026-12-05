import { formatDate } from "../../../utils/dateUtils";
import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { usePageShortcuts } from "../../../hooks/usePageShortcuts";
import { useTableKeyboardNav } from "../../../hooks/useTableKeyboardNav";

import { FaPlus, FaTimes, FaPrint, FaDownload, FaSort, FaArrowUp, FaArrowDown, FaWhatsapp } from "react-icons/fa";
import { Mail } from "lucide-react";
import { useAppSelector } from "../../../hooks/reduxHooks";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "react-toastify";

import ViewButton from "../../../components/ui/viewbutton/ViewButton";
import EditButton from "../../../components/ui/EditButton/EditButton";
import DeleteButton from "../../../components/ui/DeleteButton/DeleteButton";
import CommonConfirmModal from "../../../components/ui/CommonConfirmModal/CommonConfirmModal";
import CustomButton from "../../../components/ui/Button/Button";
import { salesOrderService } from "../../../services/salesOrderService";
import { salesProductService } from "../../../services/salesProductService";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import { DISPATCH_TYPE_OPTIONS, ORDER_SOURCE_OPTIONS } from "../../../constants/selectOption";
import DataTable from "../../../components/ui/table/DataTable";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import ExportCSVButton from "../../../components/ui/ExportCSVButton/ExportCSVButton";
import FilterPopover from "../../../components/ui/FilterPopover/FilterPopover";
import { FiClipboard, FiCheck } from "react-icons/fi";
import { SalesOrderDeliveryEstimate } from "../../../components/salesOrder/SalesOrderDeliveryEstimate";
import { useInfiniteList } from "../../../hooks/useInfiniteList";
import { usePermission } from "../../../hooks/usePermission";
import TextInput from "../../../components/form/TextInput/TextInput";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import IconButton from "../../../components/ui/IconButton/IconButton";
import EmailButton from "../../../components/ui/EmailButton/EmailButton";
import WhatsappButton from "../../../components/ui/WhatsappButton/WhatsappButton";
import { useCustomerGrades } from "../../../hooks/useCustomerGrades";
import { useCustomerTypes } from "../../../hooks/useCustomerTypes";


function groupItemsBySalesProduct(orderItems: any[], salesProducts: any[]) {
    if (!salesProducts || salesProducts.length === 0) {
        return orderItems.map((oi) => {
            const quantity = Number(oi.quantity || 0);
            const unitPrice = Number(oi.quotationUnitPrice ?? oi.unitPrice ?? oi.rate ?? 0);
            const amount = oi.amount !== undefined && oi.amount !== null && oi.amount !== ""
                ? Number(oi.amount)
                : quantity * unitPrice;
            return {
                id: oi.id || oi.productId,
                product: {
                    productName: oi.product?.productName || `Product #${oi.productId}`,
                    productCode: oi.product?.productCode,
                },
                quantity,
                unit: oi.unit || "Pcs.",
                rate: unitPrice,
                unitPrice,
                amount,
                remarks: oi.remarks || "",
            };
        });
    }

    const result: any[] = [];
    const processedIds = new Set<any>();

    // Process items grouped by salesProductId first
    const groupedBySp = new Map<string, any[]>();
    orderItems.forEach(oi => {
        const spId = oi.salesProductId ? String(oi.salesProductId) : null;
        if (spId) {
            if (!groupedBySp.has(spId)) groupedBySp.set(spId, []);
            groupedBySp.get(spId)!.push(oi);
        }
    });

    groupedBySp.forEach((items, spIdStr) => {
        const sp = salesProducts.find(s => String(s.id) === spIdStr);
        if (!sp) return;

        const spComps = (sp?.components || []).filter(
            (c: any) => c.componentProduct?.productType === "SALES_PRODUCTION"
        );
        if (spComps.length === 0) return;

        items.forEach((oi) => processedIds.add(oi.id || oi.productId));

        // Derive the sales-product-level quantity
        const calcQty = Math.max(
            ...items.map((oi) => {
                const spComp = spComps.find(
                    (c: any) => String(c.componentProductId) === String(oi.productId)
                );
                const perUnit = Number(spComp?.quantity || 1);
                return Math.round(Number(oi.quantity || 1) / perUnit);
            }),
            1
        );

        const totalPrice = items.reduce((sum: number, oi: any) => {
            const oiPrice = Number(oi.quotationUnitPrice ?? oi.unitPrice ?? oi.rate ?? 0);
            const oiAmt = oi.amount !== undefined && oi.amount !== null && oi.amount !== ""
                ? Number(oi.amount)
                : oiPrice * Number(oi.quantity || 0);
            return sum + (isNaN(oiAmt) ? 0 : oiAmt);
        }, 0);
        const unitPrice = calcQty > 0 ? totalPrice / calcQty : 0;

        result.push({
            id: `sp-${sp.id}`,
            product: {
                productName: sp.salesProductName || sp.salesProductCode,
                productCode: sp.salesProductCode,
            },
            quantity: calcQty,
            unit: "Pcs.",
            rate: unitPrice,
            unitPrice,
            amount: totalPrice,
            remarks: "",
        });
    });

    // Fallback logic for items without salesProductId
    salesProducts.forEach((sp) => {
        const spComps = (sp?.components || []).filter(
            (c: any) => c.componentProduct?.productType === "SALES_PRODUCTION"
        );
        if (spComps.length === 0) return;

        const matchingItems = orderItems.filter((oi) =>
            !processedIds.has(oi.id || oi.productId) &&
            !oi.salesProductId &&
            spComps.some((c: any) => String(c.componentProductId) === String(oi.productId))
        );
        if (matchingItems.length === 0) return;

        matchingItems.forEach((oi) => processedIds.add(oi.id || oi.productId));

        // Derive the sales-product-level quantity
        const calcQty = Math.max(
            ...matchingItems.map((oi) => {
                const spComp = spComps.find(
                    (c: any) => String(c.componentProductId) === String(oi.productId)
                );
                const perUnit = Number(spComp?.quantity || 1);
                return Math.round(Number(oi.quantity || 1) / perUnit);
            }),
            1
        );

        const totalPrice = matchingItems.reduce((sum: number, oi: any) => {
            const oiPrice = Number(oi.quotationUnitPrice ?? oi.unitPrice ?? oi.rate ?? 0);
            const oiAmt = oi.amount !== undefined && oi.amount !== null && oi.amount !== ""
                ? Number(oi.amount)
                : oiPrice * Number(oi.quantity || 0);
            return sum + (isNaN(oiAmt) ? 0 : oiAmt);
        }, 0);
        const unitPrice = calcQty > 0 ? totalPrice / calcQty : 0;

        result.push({
            id: `sp-${sp.id}`,
            product: {
                productName: sp.salesProductName || sp.salesProductCode,
                productCode: sp.salesProductCode,
            },
            quantity: calcQty,
            unit: "Pcs.",
            rate: unitPrice,
            unitPrice,
            amount: totalPrice,
            remarks: "",
        });
    });

    // Remaining items not part of any sales product
    orderItems
        .filter((oi) => !processedIds.has(oi.id || oi.productId))
        .forEach((oi) => {
            const quantity = Number(oi.quantity || 0);
            const unitPrice = Number(oi.quotationUnitPrice ?? oi.unitPrice ?? oi.rate ?? 0);
            const amount = oi.amount !== undefined && oi.amount !== null && oi.amount !== ""
                ? Number(oi.amount)
                : quantity * unitPrice;
            result.push({
                id: oi.id || oi.productId,
                product: {
                    productName: oi.product?.productName || `Product #${oi.productId}`,
                    productCode: oi.product?.productCode,
                },
                quantity,
                unit: oi.unit || "Pcs.",
                rate: unitPrice,
                unitPrice,
                amount,
                remarks: oi.remarks || "",
            });
        });

    return result;
}

const SORT_STORAGE_KEY = "sunsea_salesorder_sort_customer";
const DEFAULT_STATUS_FILTER = "DRAFT,CONFIRMED";

const SALES_ORDER_STATUS_FILTER_OPTIONS = [
    { value: DEFAULT_STATUS_FILTER, label: "Draft & Confirmed (Default)" },
    { value: "ALL", label: "All Statuses" },
    { value: "DRAFT", label: "Draft" },
    { value: "CONFIRMED", label: "Confirmed" },
    { value: "INVOICED", label: "Invoiced" },
    { value: "QUOTED", label: "Quoted" },
    { value: "QUOTATION_IN_PROGRESS", label: "Quotation In Progress" },
    { value: "QUOTATION_COMPLETED", label: "Quotation Completed" },
    { value: "COMPLETED", label: "Completed" },
    { value: "CANCELLED", label: "Cancelled" },
];

type SortOrder = "default" | "asc" | "desc";

const AllSalesOrderList: React.FC = () => {
    const navigate = useNavigate();
    const { can } = usePermission();
    const canSendWhatsappEmail = can("sales-orders.whatsapp-email") || can("sales-orders.whatsapp_email");
    const company = useAppSelector((state) => state.company.data);
    const location = useLocation();
    const searchParams = new URLSearchParams(location.search);
    const initialSearch = searchParams.get("search") || "";
    const [searchTerm, setSearchTerm] = useState(initialSearch);
    const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);

    // â”€â”€ Alphabetical Sorting with localStorage persistence â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const [sortOrder, setSortOrder] = useState<SortOrder>(() => {
        try {
            const saved = localStorage.getItem(SORT_STORAGE_KEY);
            if (saved === "asc" || saved === "desc") return saved as SortOrder;
        } catch (_) { }
        return "default";
    });

    const toggleSortOrder = useCallback(() => {
        setSortOrder((prev) => {
            let next: SortOrder = "default";
            if (prev === "default") next = "asc";
            else if (prev === "asc") next = "desc";
            else next = "default";
            try { localStorage.setItem(SORT_STORAGE_KEY, next); } catch (_) { }
            return next;
        });
    }, []);

    const REMARKS_STORAGE_KEY = "sunsea_salesorder_estimate_remarks";

    const [showEstimateModal, setShowEstimateModal] = useState(false);
    const [printShowAmount, setPrintShowAmount] = useState(true);
    const [estimateOrder, setEstimateOrder] = useState<any | null>(null);
    const [loadingEstimate, setLoadingEstimate] = useState(false);
    const [generatingPdf, setGeneratingPdf] = useState(false);
    const estimateDialogRef = useRef<HTMLDivElement>(null);

    // Email / WhatsApp Estimation Bill state
    const [showEmailModal, setShowEmailModal] = useState(false);
    const [emailOrder, setEmailOrder] = useState<any | null>(null);
    const [recipientEmail, setRecipientEmail] = useState("");
    const [emailSubject, setEmailSubject] = useState("");
    const [emailMessage, setEmailMessage] = useState("");
    const [sendingEmail, setSendingEmail] = useState(false);

    const [showWhatsappModal, setShowWhatsappModal] = useState(false);
    const [whatsappOrder, setWhatsappOrder] = useState<any | null>(null);
    const [recipientPhone, setRecipientPhone] = useState("");
    const [whatsappMessage, setWhatsappMessage] = useState("");
    const [sendingWhatsapp, setSendingWhatsapp] = useState(false);
    const [sendWithAmount, setSendWithAmount] = useState(true);
    const [sendItemRemarks, setSendItemRemarks] = useState<Record<string, string> | undefined>(undefined);

    // Remarks persisted across browser sessions via localStorage
    const [remarksMap, setRemarksMap] = useState<Record<number, Record<string | number, string>>>(() => {
        try {
            const saved = localStorage.getItem(REMARKS_STORAGE_KEY);
            return saved ? JSON.parse(saved) : {};
        } catch (_) {
            return {};
        }
    });

    // Draft remarks for active editing session inside the open modal
    const [draftRemarks, setDraftRemarks] = useState<Record<string | number, string>>({});
    const [showSaveConfirmModal, setShowSaveConfirmModal] = useState(false);

    // Check if user made modifications compared to saved remarks
    const isRemarksDirty = useMemo(() => {
        if (!estimateOrder?.id) return false;
        const saved = remarksMap[estimateOrder.id] || {};
        const allKeys = new Set([...Object.keys(saved), ...Object.keys(draftRemarks)]);
        for (const k of allKeys) {
            const dVal = (draftRemarks[k] ?? "").trim();
            const sVal = (saved[k] ?? "").trim();
            if (dVal !== sVal) return true;
        }
        return false;
    }, [estimateOrder?.id, remarksMap, draftRemarks]);

    const handleRequestCloseEstimate = useCallback(() => {
        if (isRemarksDirty) {
            setShowSaveConfirmModal(true);
        } else {
            setShowEstimateModal(false);
        }
    }, [isRemarksDirty]);

    const handleConfirmSaveAndClose = useCallback(() => {
        if (estimateOrder?.id) {
            const updated = {
                ...remarksMap,
                [estimateOrder.id]: { ...draftRemarks },
            };
            setRemarksMap(updated);
            try {
                localStorage.setItem(REMARKS_STORAGE_KEY, JSON.stringify(updated));
            } catch (_) { }
            toast.success("Remarks saved successfully!");
        }
        setShowSaveConfirmModal(false);
        setShowEstimateModal(false);
    }, [estimateOrder?.id, remarksMap, draftRemarks]);

    const handleDiscardAndClose = useCallback(() => {
        setDraftRemarks({});
        setShowSaveConfirmModal(false);
        setShowEstimateModal(false);
        toast.info("Changes discarded.");
    }, []);

    const handleCancelClose = useCallback(() => {
        setShowSaveConfirmModal(false);
    }, []);

    const handleSaveRemarksDirectly = useCallback(() => {
        if (estimateOrder?.id) {
            const updated = {
                ...remarksMap,
                [estimateOrder.id]: { ...draftRemarks },
            };
            setRemarksMap(updated);
            try {
                localStorage.setItem(REMARKS_STORAGE_KEY, JSON.stringify(updated));
            } catch (_) { }
            toast.success("Remarks saved successfully!");
        }
    }, [estimateOrder?.id, remarksMap, draftRemarks]);

    // Focus the first remark input when the Estimate modal opens
    useEffect(() => {
        if (!showEstimateModal || !estimateOrder) return;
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
        return () => clearTimeout(timer);
    }, [showEstimateModal, estimateOrder]);

    // Handle Escape, F2 save, and arrow/Enter keyboard navigation inside Estimate modal
    useEffect(() => {
        if (!showEstimateModal) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (showSaveConfirmModal || showEmailModal || showWhatsappModal) return;
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                handleRequestCloseEstimate();
                return;
            }
            if (e.key === "F2") {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                if (isRemarksDirty) {
                    handleSaveRemarksDirectly();
                } else {
                    const printBtn = estimateDialogRef.current?.querySelector<HTMLButtonElement>("[data-estimate-print-btn]");
                    if (printBtn) {
                        printBtn.click();
                    } else {
                        window.print();
                    }
                }
                return;
            }
            const target = e.target as HTMLElement | null;
            if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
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

        window.addEventListener("keydown", handleKeyDown, true);
        return () => {
            window.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [showEstimateModal, showSaveConfirmModal, showEmailModal, showWhatsappModal, isRemarksDirty, handleRequestCloseEstimate, handleSaveRemarksDirectly]);

    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<number | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const handleDeleteConfirm = async () => {
        if (itemToDelete === null || isDeleting) return;
        setIsDeleting(true);
        try {
            await salesOrderService.delete(itemToDelete);
            toast.success("Sales order deleted successfully!");
            setShowDeleteModal(false);
            setItemToDelete(null);
            refresh();
        } catch (error: any) {
            toast.error(error?.response?.data?.message || "Failed to delete order");
        } finally {
            setIsDeleting(false);
        }
    };

    const triggerDelete = useCallback((id: number) => {
        setItemToDelete(id);
        setShowDeleteModal(true);
    }, []);

    const generatePdf = async (action: "view" | "download") => {
        if (!estimateOrder) return;
        setGeneratingPdf(true);
        try {
            const html2canvas = (await import("html2canvas-pro")).default;
            const { jsPDF } = await import("jspdf");

            const element = document.getElementById("pdf-estimate-section");
            if (!element) {
                toast.error("Estimate elements not found");
                return;
            }

            // scale 3 renders borders crisply so every table line prints as solid
            // black N/A same weight as the outer outline (no gray anti-alias blur)
            const canvas = await html2canvas(element, { scale: 3, useCORS: true });
            const imgData = canvas.toDataURL("image/png");

            const pdf = new jsPDF("p", "mm", "a4");
            const margin = 8; // consistent margin on all sides
            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();

            const imgWidth = pageWidth - 2 * margin;
            const imgHeight = (canvas.height * imgWidth) / canvas.width;
            const availableHeight = pageHeight - 2 * margin;

            if (imgHeight <= availableHeight) {
                // Single page N/A use actual image height, not page height (avoids vertical stretching)
                pdf.addImage(imgData, "PNG", margin, margin, imgWidth, imgHeight);
            } else {
                // Multi-page N/A slice across pages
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
                // File name = sales order number (e.g. SO-2026-001.pdf)
                pdf.save(`${estimateOrder?.orderNo || "sales-order"}.pdf`);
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

    const handleOpenEstimate = async (salesOrderId: number) => {
        setLoadingEstimate(true);
        setShowEstimateModal(true);
        setEstimateOrder(null);
        // Load saved remarks into draft
        const saved = remarksMap[salesOrderId] || {};
        setDraftRemarks({ ...saved });

        try {
            const [orderData, salesProducts] = await Promise.all([
                salesOrderService.fetchById(salesOrderId),
                salesProductService.fetchAll().catch(() => []),
            ]);

            // Group items by sales product (e.g. "Arasan Bucket") instead of
            // showing individual components (20L Bucket, Bucket Lid, …)
            const groupedItems = groupItemsBySalesProduct(
                orderData.items || [],
                Array.isArray(salesProducts) ? salesProducts : []
            );

            setEstimateOrder({ ...orderData, items: groupedItems });
        } catch (error) {
            toast.error("Failed to load sales order estimate");
            setShowEstimateModal(false);
        } finally {
            setLoadingEstimate(false);
        }
    };

    // Merge typed remarks into order items for PDF rendering
    const estimateOrderForPdf = estimateOrder
        ? {
            ...estimateOrder,
            items: estimateOrder.items?.map((item: any) => ({
                ...item,
                remarks:
                    draftRemarks[item.id] !== undefined
                        ? draftRemarks[item.id]
                        : item.remarks ?? "",
            })),
        }
        : null;

    const loadOrderForSend = async (itemOrId: any, preloaded?: any) => {
        if (preloaded) return preloaded;
        return salesOrderService.fetchById(itemOrId.id ?? itemOrId);
    };

    const handleOpenEmailModal = async (
        item: any,
        options?: { preloadedOrder?: any; withAmount?: boolean; itemRemarks?: Record<string, string> }
    ) => {
        try {
            setSendingEmail(true);
            const fullOrder = await loadOrderForSend(item, options?.preloadedOrder);
            const savedRemarks = options?.itemRemarks ?? remarksMap[fullOrder.id];
            setEmailOrder(fullOrder);
            setRecipientEmail(fullOrder.customer?.email || "");
            setEmailSubject(`Sales Order Estimate ${fullOrder.orderNo}`);
            setEmailMessage(
                `Dear ${fullOrder.customer?.displayName || fullOrder.customer?.firmName || "Customer"},\n\nPlease find the attached estimation bill for Sales Order ${fullOrder.orderNo}.\n\nBest regards,\n${company?.companyName || "Sunsea"}`
            );
            setSendWithAmount(options?.withAmount ?? true);
            setSendItemRemarks(savedRemarks ? { ...savedRemarks } : undefined);
            setShowEmailModal(true);
        } catch {
            toast.error("Failed to load sales order details");
        } finally {
            setSendingEmail(false);
        }
    };

    const handleSendEmail = async () => {
        if (!emailOrder || !recipientEmail) {
            toast.error("Recipient email is required.");
            return;
        }
        setSendingEmail(true);
        try {
            await salesOrderService.emailEstimate(
                emailOrder.id,
                recipientEmail,
                emailSubject,
                emailMessage,
                sendWithAmount,
                sendItemRemarks
            );
            toast.success("Estimation bill emailed successfully!");
            setShowEmailModal(false);
            setTimeout(() => tableRef.current?.focus({ preventScroll: true }), 100);
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to send email");
        } finally {
            setSendingEmail(false);
        }
    };

    const getCustomerContactOptions = (customer: any, kind: "email" | "phone") => {
        const list: Array<{ label: string; value: string }> = [];
        const seen = new Set<string>();
        const pushVal = (label: string, raw?: unknown) => {
            if (raw == null) return;
            const v = String(raw).trim();
            const key = kind === "email" ? v.toLowerCase() : v;
            if (!v || seen.has(key)) return;
            seen.add(key);
            list.push({ label, value: v });
        };
        if (!customer) return list;
        if (kind === "email") {
            pushVal("Primary", customer.email);
            pushVal("Alternative", customer.altEmail);
        } else {
            if (Array.isArray(customer.mobile)) {
                customer.mobile.forEach((m: any) => pushVal(m?.label || "Mobile", m?.number || m?.value));
            } else if (typeof customer.mobile === "string") {
                pushVal("Mobile", customer.mobile);
            }
            pushVal("Alternative", customer.altPhone);
            pushVal("Phone", customer.phone);
        }
        return list;
    };

    const renderRecipientField = (
        label: string,
        type: "email" | "text",
        placeholder: string,
        value: string,
        onChange: (val: string) => void,
        options: Array<{ label: string; value: string }>
    ) => (
        <div>
            <label className="block text-sm font-medium text-ink-muted mb-1">{label}</label>
            {options.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                    {options.map((opt) => {
                        const active = value.trim().toLowerCase() === opt.value.toLowerCase();
                        return (
                            <button
                                key={`${opt.label}-${opt.value}`}
                                type="button"
                                onClick={() => onChange(opt.value)}
                                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                                    active
                                        ? "bg-primary/15 border-primary text-primary"
                                        : "bg-card-2 border-line-soft text-ink-subtle hover:text-ink hover:border-line"
                                }`}
                            >
                                {opt.label}: {opt.value}
                            </button>
                        );
                    })}
                </div>
            )}
            <input
                type={type}
                placeholder={placeholder}
                className="w-full px-3 py-2 border border-line rounded-lg text-sm bg-card text-ink"
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />
        </div>
    );

    const handleOpenWhatsappModal = async (
        item: any,
        options?: { preloadedOrder?: any; withAmount?: boolean; itemRemarks?: Record<string, string> }
    ) => {
        try {
            setSendingWhatsapp(true);
            const fullOrder = await loadOrderForSend(item, options?.preloadedOrder);
            const savedRemarks = options?.itemRemarks ?? remarksMap[fullOrder.id];
            setWhatsappOrder(fullOrder);

            const phones = getCustomerContactOptions(fullOrder.customer, "phone");
            setRecipientPhone(phones[0]?.value || fullOrder.mobile || "");
            setWhatsappMessage(
                `Dear ${fullOrder.customer?.displayName || fullOrder.customer?.firmName || "Customer"},\n\nPlease find the attached estimation bill for Sales Order ${fullOrder.orderNo}.\n\nBest regards,\n${company?.companyName || "Sunsea"}`
            );
            setSendWithAmount(options?.withAmount ?? true);
            setSendItemRemarks(savedRemarks ? { ...savedRemarks } : undefined);
            setShowWhatsappModal(true);
        } catch {
            toast.error("Failed to load sales order details");
        } finally {
            setSendingWhatsapp(false);
        }
    };

    const handleSendWhatsapp = async () => {
        if (!whatsappOrder || !recipientPhone) {
            toast.error("Recipient phone is required.");
            return;
        }
        setSendingWhatsapp(true);
        try {
            const formattedPhone = recipientPhone.replace(/^\+/, "");
            await salesOrderService.whatsappEstimate(
                whatsappOrder.id,
                formattedPhone,
                whatsappMessage,
                sendWithAmount,
                sendItemRemarks
            );
            toast.success("Estimation bill sent via WhatsApp successfully!");
            setShowWhatsappModal(false);
            setTimeout(() => tableRef.current?.focus({ preventScroll: true }), 100);
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to send WhatsApp message");
        } finally {
            setSendingWhatsapp(false);
        }
    };

    const renderAmountOptionToggle = () => (
        <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs font-medium text-ink-subtle">Estimation Format</span>
            <div className="inline-flex rounded-lg bg-card-2 p-1 border border-line-soft text-xs">
                <button
                    type="button"
                    onClick={() => setSendWithAmount(true)}
                    className={`px-3 py-1 rounded-md font-medium transition-all ${sendWithAmount ? "bg-emerald-500 text-white shadow" : "text-ink-subtle hover:text-ink"}`}
                >
                    With Amount
                </button>
                <button
                    type="button"
                    onClick={() => setSendWithAmount(false)}
                    className={`px-3 py-1 rounded-md font-medium transition-all ${!sendWithAmount ? "bg-blue-600 text-white shadow" : "text-ink-subtle hover:text-ink"}`}
                >
                    Without Amount
                </button>
            </div>
        </div>
    );

    // â”€â”€â”€ Filters â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const { customerGrades } = useCustomerGrades();
    const { customerTypes } = useCustomerTypes();
    const [statusFilter, setStatusFilter] = useState<string>(DEFAULT_STATUS_FILTER);
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [customerGradeId, setCustomerGradeId] = useState("");
    const [customerTypeId, setCustomerTypeId] = useState("");
    const [orderSource, setOrderSource] = useState("");

    // â”€â”€ Draft values inside the popover (only applied on "Apply") â”€â”€
    const [draftStatusFilter, setDraftStatusFilter] = useState<string>(DEFAULT_STATUS_FILTER);
    const [draftFromDate, setDraftFromDate] = useState("");
    const [draftToDate, setDraftToDate] = useState("");
    const [draftCustomerGradeId, setDraftCustomerGradeId] = useState("");
    const [draftCustomerTypeId, setDraftCustomerTypeId] = useState("");
    const [draftOrderSource, setDraftOrderSource] = useState("");

    const hasStatusFilterOverride = statusFilter !== DEFAULT_STATUS_FILTER;
    const hasActiveFilters = !!(fromDate || toDate || customerGradeId || customerTypeId || orderSource || hasStatusFilterOverride);
    const activeFilterCount = [fromDate, toDate, customerGradeId, customerTypeId, orderSource, hasStatusFilterOverride ? statusFilter : ""].filter(Boolean).length;

    // Debounce search
    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    const { items: sortedData, total, loading, loadingMore, hasMore, loadMore, refresh } = useInfiniteList({
        fetcher: useCallback((page: number, pageSize: number) => salesOrderService.fetchAll({
            page,
            pageSize,
            search: debouncedSearch || undefined,
            status: (statusFilter || DEFAULT_STATUS_FILTER) as any,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            customerGradeId: customerGradeId || undefined,
            customerTypeId: customerTypeId || undefined,
            orderSource: orderSource || undefined,
            sortBy: (sortOrder === "asc" || sortOrder === "desc") ? "customer" : undefined,
            sortOrder: (sortOrder === "asc" || sortOrder === "desc") ? sortOrder : undefined,
        }).then(r => ({ data: r.data || [], total: r.total ?? 0 })),
        [debouncedSearch, statusFilter, fromDate, toDate, customerGradeId, customerTypeId, orderSource, sortOrder]),
        resetKey: `${debouncedSearch}:${statusFilter}:${fromDate}:${toDate}:${customerGradeId}:${customerTypeId}:${orderSource}:${sortOrder}`,
        socketModule: "salesOrder",
        enabled: can("sales-orders.view"),
    });

    const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchTerm(e.target.value);
    }, []);

    const handleOpenFilter = () => {
        setDraftStatusFilter(statusFilter);
        setDraftFromDate(fromDate);
        setDraftToDate(toDate);
        setDraftCustomerGradeId(customerGradeId);
        setDraftCustomerTypeId(customerTypeId);
        setDraftOrderSource(orderSource);
    };

    const handleApplyFilters = () => {
        setStatusFilter(draftStatusFilter || DEFAULT_STATUS_FILTER);
        setFromDate(draftFromDate);
        setToDate(draftToDate);
        setCustomerGradeId(draftCustomerGradeId);
        setCustomerTypeId(draftCustomerTypeId);
        setOrderSource(draftOrderSource);
    };

    const handleClearFilters = () => {
        setDraftStatusFilter(DEFAULT_STATUS_FILTER);
        setDraftFromDate("");
        setDraftToDate("");
        setDraftCustomerGradeId("");
        setDraftCustomerTypeId("");
        setDraftOrderSource("");
        setStatusFilter(DEFAULT_STATUS_FILTER);
        setFromDate("");
        setToDate("");
        setCustomerGradeId("");
        setCustomerTypeId("");
        setOrderSource("");
    };



    const handleOpenView = useCallback((id: number) => {
        navigate(`/sales-order/details/${id}`);
    }, [navigate]);

    const handleOpenEdit = useCallback((item: any) => {
        navigate(`/sales-order/edit/${item.id}`, { state: item });
    }, [navigate]);

    const handleOpenAdd = useCallback(() => {
        navigate("/sales-order/create");
    }, [navigate]);

    const fetchSalesOrdersForExport = useCallback(async () => {
        const res = await salesOrderService.fetchAll({
            page: 1,
            pageSize: 100000,
            search: debouncedSearch || undefined,
            status: (statusFilter || DEFAULT_STATUS_FILTER) as any,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            customerGradeId: customerGradeId || undefined,
            customerTypeId: customerTypeId || undefined,
            orderSource: orderSource || undefined,
            sortBy: (sortOrder === "asc" || sortOrder === "desc") ? "customer" : undefined,
            sortOrder: (sortOrder === "asc" || sortOrder === "desc") ? sortOrder : undefined,
        });
        return Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
    }, [debouncedSearch, statusFilter, fromDate, toDate, customerGradeId, customerTypeId, orderSource, sortOrder]);

    const { csvColumns, csvFilename } = useMemo(() => {
        const columns = [
            { header: "Order No", accessor: (item: any) => item.orderNo || "" },
            { header: "Order Date", accessor: (item: any) => item.orderDate ? formatDate(item.orderDate) : "" },
            { header: "Customer", accessor: (item: any) => item.customer?.displayName || item.customer?.firmName || item.customerName || "" },
            { header: "Net Amount", accessor: (item: any) => item.netAmount != null ? Number(item.netAmount).toFixed(2) : "0.00" },
            { header: "Order Source", accessor: (item: any) => item.orderSource || "" },
            { header: "Status", accessor: (item: any) => item.status || "" },
        ];
        return {
            csvColumns: columns,
            csvFilename: `Sales_Orders_List_${new Date().toISOString().split("T")[0]}.csv`,
        };
    }, []);

    const tableRef = useRef<HTMLDivElement>(null);
    const { focusedIndex, setFocusedIndex } = useTableKeyboardNav({
        count: sortedData.length,
        onEnter: (i) => { const item = sortedData[i]; if (item) handleOpenView(item.id); },
        onEdit: (i) => { const item = sortedData[i]; if (item && item.status === "DRAFT") handleOpenEdit(item); },
        containerRef: tableRef,
    });

    usePageShortcuts({
        onRefresh: () => refresh(),
        onNew: () => can("sales-orders.create") && handleOpenAdd(),
        onSort: () => toggleSortOrder(),
        onDelete: () => {
            if (!can("sales-orders.delete")) return;
            const focused = sortedData[focusedIndex];
            if (focused && focused.status === "DRAFT") {
                triggerDelete(focused.id);
            }
        },
    });

    return (
        <div className="w-full">
            <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden">
                {/* Page Header */}
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-3 border-b border-line shrink-0">
                    <div>
                        <h2 className="text-2xl font-bold text-ink flex items-center gap-2">
                            Sales Order Management
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-white shadow-xs dark:bg-slate-800/90 dark:text-slate-200 dark:border dark:border-slate-700/60">
                                {total ?? sortedData?.length}
                            </span>
                        </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 relative w-full lg:w-auto">
                        <SearchInput
                            value={searchTerm}
                            onChange={handleSearch}
                            placeholder="Search orders..."
                        />

                        {/* â”€â”€ Filter trigger button â”€â”€ */}
                        <FilterPopover
                            activeFilterCount={activeFilterCount}
                            hasActiveFilters={hasActiveFilters}
                            onApply={handleApplyFilters}
                            onClear={handleClearFilters}
                            onOpen={handleOpenFilter}
                        >
                            <div className="space-y-3">
                                <SelectInput
                                    label="Status"
                                    name="statusFilter"
                                    value={draftStatusFilter}
                                    options={SALES_ORDER_STATUS_FILTER_OPTIONS}
                                    searchable={false}
                                    onChange={(e) => setDraftStatusFilter(e.target.value || DEFAULT_STATUS_FILTER)}
                                />

                                <TextInput
                                    label="From Date"
                                    name="fromDate"
                                    type="date"
                                    value={draftFromDate}
                                    max={draftToDate || undefined}
                                    onChange={(e) => setDraftFromDate(e.target.value)}
                                />

                                <TextInput
                                    label="To Date"
                                    name="toDate"
                                    type="date"
                                    value={draftToDate}
                                    min={draftFromDate || undefined}
                                    onChange={(e) => setDraftToDate(e.target.value)}
                                />

                                <SelectInput
                                    label="Customer Type"
                                    name="customerTypeId"
                                    value={draftCustomerTypeId}
                                    defaultOptionLabel="All Types"
                                    options={customerTypes.map((t) => ({ label: t.name, value: String(t.id) }))}
                                    searchable={false}
                                    onChange={(e) => setDraftCustomerTypeId(e.target.value)}
                                />

                                <SelectInput
                                    label="Customer Grade"
                                    name="customerGradeId"
                                    value={draftCustomerGradeId}
                                    defaultOptionLabel="All Grades"
                                    options={customerGrades.map((g) => ({ label: g.name, value: String(g.id) }))}
                                    searchable={false}
                                    onChange={(e) => setDraftCustomerGradeId(e.target.value)}
                                />

                                <SelectInput
                                    label="Order Source"
                                    name="orderSource"
                                    value={draftOrderSource}
                                    defaultOptionLabel="All Sources"
                                    options={ORDER_SOURCE_OPTIONS}
                                    searchable={false}
                                    onChange={(e) => setDraftOrderSource(e.target.value)}
                                />
                            </div>
                        </FilterPopover>

                        {can("sales-orders.export") && (
                            <ExportCSVButton
                                fetchData={fetchSalesOrdersForExport}
                                columns={csvColumns}
                                filename={csvFilename}
                                text="Export"
                            />
                        )}

                        {can("sales-orders.create") && (
                            <CustomButton
                                text="Add Sales Order"
                                icon={FaPlus}
                                onClick={handleOpenAdd}
                            />
                        )}
                    </div>
                </div>

                {/* Table */}
                <div ref={tableRef} tabIndex={0} data-table-nav className="flex-1 min-h-0 flex flex-col outline-none">
                    <DataTable
                        className="border-0 rounded-none shadow-none"
                        onLoadMore={loadMore}
                        loadingMore={loadingMore}
                        hasMore={hasMore}
                        data={sortedData}
                        rowKey={(item) => item.id}
                        loading={loading}
                        emptyMessage="No sales orders found."
                        rowClassName={(_, i) => i === focusedIndex ? "bg-primary/8" : ""}
                        onRowClick={(item, i) => { setFocusedIndex(i); handleOpenView(item.id); }}
                        columns={[
                            {
                                header: "#",
                                width: "60px",
                                render: (_item, index) => index + 1,
                            },
                            { header: "ORDER NO", accessor: "orderNo" },
                            { header: "ORDER DATE", render: (item) => formatDate(item.orderDate) },
                            {
                                header: "CUSTOMER",
                                headerNode: (
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); toggleSortOrder(); }}
                                        title={`Sort by Customer: ${sortOrder === "default" ? "Default" : sortOrder === "asc" ? "A â†’ Z" : "Z â†’ A"} (F6)`}
                                        className="flex items-center gap-1.5 cursor-pointer select-none group/sort bg-transparent border-none p-0 text-inherit font-inherit uppercase tracking-[1.5px] outline-none hover:opacity-90 transition-opacity"
                                    >
                                        <span className={sortOrder !== "default" ? "text-primary font-black" : "group-hover/sort:text-ink transition-colors"}>
                                            CUSTOMER
                                        </span>
                                        <span className={`inline-flex items-center justify-center w-4 h-4 rounded transition-all duration-200 ${sortOrder === "asc" || sortOrder === "desc" ? "bg-primary/20 text-primary scale-110" : "text-ink-subtle/60 group-hover/sort:text-ink group-hover/sort:bg-card-2"}`}>
                                            {sortOrder === "asc" ? <FaArrowUp size={10} /> : sortOrder === "desc" ? <FaArrowDown size={10} /> : <FaSort size={10} />}
                                        </span>
                                        {sortOrder !== "default" && (
                                            <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-primary text-white tracking-tighter shadow-xs">
                                                {sortOrder === "asc" ? "A-Z" : "Z-A"}
                                            </span>
                                        )}
                                    </button>
                                ),
                                render: (item) => item.customer?.displayName || item.customer?.firmName || "N/A",
                            },
                            // { header: "DISPATCH", render: (item) => item?.dispatchType },
                            { header: "STATUS", render: (item) => <StatusBadge status={item.status || ""} /> },
                            {
                                header: "ACTIONS",
                                width: "260px",
                                align: "center",
                                render: (item) => (
                                    <div
                                        className="flex items-center justify-center gap-1.5 whitespace-nowrap"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        {canSendWhatsappEmail && (
                                            <EmailButton onClick={() => handleOpenEmailModal(item)} />
                                        )}
                                        {canSendWhatsappEmail && (
                                            <WhatsappButton onClick={() => handleOpenWhatsappModal(item)} />
                                        )}
                                        <ViewButton
                                            onClick={() => handleOpenView(item.id)}
                                        />
                                        <IconButton
                                            icon={FiClipboard}
                                            variant="info"
                                            size="sm"
                                            title="Print / View Sales Order"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleOpenEstimate(item.id);
                                            }}
                                        />

                                        <>
                                            {can("sales-orders.edit") && (
                                                <EditButton
                                                    onClick={(e) => {
                                                        e?.stopPropagation();
                                                        handleOpenEdit(item);
                                                    }}
                                                />
                                            )}
                                            {can("sales-orders.delete") && item.status === "DRAFT" && (
                                                <DeleteButton
                                                    onClick={(e) => {
                                                        e?.stopPropagation();
                                                        triggerDelete(item.id);
                                                    }}
                                                />
                                            )}
                                        </>

                                    </div>
                                ),
                            },
                        ]}
                    />
                </div>
            </div>

            {/* Sales Order Estimate Modal (Tailwind CSS - On-Screen Only) */}
            {showEstimateModal && (
                <>
                    {/* Print-isolation: when modal is open, hide everything except the estimate */}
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
                        #print-only-estimate-section,
                        #print-only-estimate-section * {
                            visibility: visible !important;
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                        }
                        #print-only-estimate-section {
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
                        .no-print {
                            display: none !important;
                        }
                    }
                `}</style>
                    <div className="fixed inset-0 z-50 overflow-y-auto no-print" data-escape-guarded={true}>
                        {/* Backdrop */}
                        <div
                            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity"
                            onClick={handleRequestCloseEstimate}
                        />

                        {/* Modal Wrapper */}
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
                                        onClick={handleRequestCloseEstimate}
                                        className="rounded-lg p-1 text-ink-subtle hover:bg-card-2 hover:text-ink-muted transition-colors"
                                    >
                                        <FaTimes size={18} />
                                    </button>
                                </div>

                                {/* Body */}
                                <div className="p-6 bg-card-2 min-h-[400px] max-h-[calc(100vh-200px)] overflow-y-auto">
                                    {loadingEstimate ? (
                                        <div className="flex flex-col items-center justify-center py-20 h-full">
                                            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div>
                                            <span className="mt-4 text-ink-subtle font-semibold">Loading details...</span>
                                        </div>
                                    ) : estimateOrder ? (
                                        <SalesOrderDeliveryEstimate
                                            order={estimateOrder}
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
                                            Failed to load sales order details.
                                        </div>
                                    )}
                                </div>

                                {/* Footer */}
                                <div className="px-6 py-4 border-t border-line-soft bg-card-2 flex items-center justify-between">
                                    <div>
                                        {isRemarksDirty && (
                                            <span className="text-xs text-amber-500 font-semibold flex items-center gap-1.5 animate-pulse">
                                                â— Unsaved changes in remarks
                                            </span>
                                        )}
                                    </div>
                                    {estimateOrder && (
                                        <div className="flex flex-wrap gap-2">
                                            <CustomButton
                                                text="Save Remarks"
                                                icon={FiCheck}
                                                onClick={handleSaveRemarksDirectly}
                                                variant="primary"
                                                disabled={!isRemarksDirty}
                                            />
                                            {canSendWhatsappEmail && (
                                                <>
                                                    <CustomButton
                                                        text="Email"
                                                        icon={Mail}
                                                        onClick={() => handleOpenEmailModal(estimateOrder, {
                                                            preloadedOrder: estimateOrder,
                                                            withAmount: printShowAmount,
                                                            itemRemarks: Object.fromEntries(Object.entries(draftRemarks).map(([k, v]) => [String(k), v])),
                                                        })}
                                                        variant="secondary"
                                                    />
                                                    <CustomButton
                                                        text="WhatsApp"
                                                        icon={FaWhatsapp}
                                                        onClick={() => handleOpenWhatsappModal(estimateOrder, {
                                                            preloadedOrder: estimateOrder,
                                                            withAmount: printShowAmount,
                                                            itemRemarks: Object.fromEntries(Object.entries(draftRemarks).map(([k, v]) => [String(k), v])),
                                                        })}
                                                        variant="secondary"
                                                    />
                                                </>
                                            )}
                                            <CustomButton
                                                text="Print"
                                                icon={FaPrint}
                                                data-estimate-print-btn
                                                onClick={() => window.print()}
                                                variant="secondary"
                                            />
                                            <CustomButton
                                                text={generatingPdf ? "Downloading..." : "Download PDF"}
                                                icon={FaDownload}
                                                onClick={() => generatePdf("download")}
                                                variant="secondary"
                                                disabled={generatingPdf}
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}

            {/* Print-Only Estimate Section */}
            {estimateOrderForPdf && (
                <div id="print-only-estimate-section" className="hidden print:block">
                    <SalesOrderDeliveryEstimate
                        order={estimateOrderForPdf}
                        company={company}
                        formatDate={formatDate}
                        showAmount={printShowAmount}
                    />
                </div>
            )}

            {/* Off-screen section for PDF generation */}
            {estimateOrderForPdf && (
                <div id="pdf-estimate-section" style={{ position: "absolute", left: "-9999px", top: "0", width: "794px", minHeight: "1123px", background: "white" }}>
                    <SalesOrderDeliveryEstimate
                        order={estimateOrderForPdf}
                        company={company}
                        formatDate={formatDate}
                        showAmount={printShowAmount}
                    />
                </div>
            )}

            {/* Unsaved Remarks Confirmation Modal (2 Options: Discard & Save) */}
            <CommonConfirmModal
                show={showSaveConfirmModal}
                onHide={handleCancelClose}
                onCancel={handleDiscardAndClose}
                onConfirm={handleConfirmSaveAndClose}
                title="Save Remarks Changes?"
                message="You have modified the Remarks. Do you want to save the changes before closing?"
                warningText=""
                confirmText="Save"
                cancelText="Discard"
                cancelVariant="danger"
                confirmVariant="primary"
                confirmIcon={FiCheck}
                isDangerous={false}
            />

            {/* Delete Modal */}
            <CommonConfirmModal
                show={showDeleteModal}
                onHide={() => setShowDeleteModal(false)}
                onConfirm={handleDeleteConfirm}
                title="Delete Sales Order"
                message="Are you sure you want to delete this sales order? This action cannot be undone."
                confirmText="Delete"
                confirmVariant="danger"
                isDangerous={true}
                isLoading={isDeleting}
                loadingText="Deleting..."
            />

            {/* Send Email Modal */}
            <CommonConfirmModal
                show={showEmailModal}
                onHide={() => {
                    setShowEmailModal(false);
                    setTimeout(() => tableRef.current?.focus({ preventScroll: true }), 100);
                }}
                onConfirm={handleSendEmail}
                title="Send Estimation Bill Email"
                message={
                    <div className="text-left mt-2 flex flex-col gap-3">
                        <p className="text-sm text-ink-subtle">
                            Send estimation bill PDF for <strong className="text-ink">{emailOrder?.orderNo}</strong> via email:
                        </p>
                        {renderRecipientField(
                            "Recipient Email",
                            "email",
                            "customer@example.com",
                            recipientEmail,
                            setRecipientEmail,
                            getCustomerContactOptions(emailOrder?.customer, "email")
                        )}
                        {renderAmountOptionToggle()}
                    </div>
                }
                warningText="This will generate the estimation bill PDF and send it to the customer's email."
                confirmText="Send Email"
                loadingText="Sending..."
                confirmIcon={Mail}
                confirmVariant="primary"
                isLoading={sendingEmail}
            />

            {/* Send WhatsApp Modal */}
            <CommonConfirmModal
                show={showWhatsappModal}
                onHide={() => {
                    setShowWhatsappModal(false);
                    setTimeout(() => tableRef.current?.focus({ preventScroll: true }), 100);
                }}
                onConfirm={handleSendWhatsapp}
                title="Send Estimation Bill WhatsApp"
                message={
                    <div className="text-left mt-2 flex flex-col gap-3">
                        <p className="text-sm text-ink-subtle">
                            Send estimation bill PDF for <strong className="text-ink">{whatsappOrder?.orderNo}</strong> via WhatsApp:
                        </p>
                        {renderRecipientField(
                            "Phone Number (with country code, e.g. 919876543210)",
                            "text",
                            "919876543210",
                            recipientPhone,
                            setRecipientPhone,
                            getCustomerContactOptions(whatsappOrder?.customer, "phone")
                        )}
                        {renderAmountOptionToggle()}
                    </div>
                }
                warningText="This will generate the estimation bill PDF and send it to the customer's WhatsApp."
                confirmText="Send WhatsApp"
                loadingText="Sending..."
                confirmIcon={FaWhatsapp}
                confirmVariant="primary"
                isLoading={sendingWhatsapp}
            />
        </div>
    );
};

export default AllSalesOrderList;
