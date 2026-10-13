import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { FaPlus, FaUsersCog, FaMapMarkedAlt, FaArrowUp, FaArrowDown, FaSort, FaClipboardList, FaReceipt, FaBook, FaMoneyBillWave } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import ViewButton from "../../../components/ui/viewbutton/ViewButton";
import EditButton from "../../../components/ui/EditButton/EditButton";
import DeleteButton from "../../../components/ui/DeleteButton/DeleteButton";
import IconButton from "../../../components/ui/IconButton/IconButton";
import CustomButton from "../../../components/ui/Button/Button";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import CommonConfirmModal from "../../../components/ui/CommonConfirmModal/CommonConfirmModal";
import CommonViewModal from "../../../components/ui/CommonViewModal/CommonViewModal";
import { usePermission } from "../../../hooks/usePermission";
import { useListCache, markStaleByPrefix } from "../../../hooks/useListCache";
import { useTableKeyboardNav } from "../../../hooks/useTableKeyboardNav";
import { usePageShortcuts } from "../../../hooks/usePageShortcuts";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import ExportCSVButton from "../../../components/ui/ExportCSVButton/ExportCSVButton";
import { salesRepService } from "../../../services/salesRepService";
import type { SalesRep, AllocatedCustomer } from "../../../types/salesRep.types";
import CustomerAllocationModal from "../components/CustomerAllocationModal";
import SalesRepHandoverModal from "../components/SalesRepHandoverModal";

const ITEMS_PER_PAGE = 15;
const CACHE_PREFIX = "sales_reps_list_";
const SORT_STORAGE_KEY = "sales_reps_sort_order";
type SortOrder = "default" | "asc" | "desc";


export const SalesRepListPage: React.FC = () => {
  const navigate = useNavigate();
  const tableRef = useRef<HTMLDivElement>(null);
  const { can } = usePermission();

  const canView = can("sales-reps.view");
  const canCreate = can("sales-reps.create");
  const canEdit = can("sales-reps.edit");
  const canDelete = can("sales-reps.delete");
  const canExport = can("sales-reps.export");
  const canViewDailyLog = can("sales-rep-daily-log.view");

  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [regionFilter, setRegionFilter] = useState("");

  // Draft filters inside popover
  const [draftStatus, setDraftStatus] = useState("");
  const [draftRegion, setDraftRegion] = useState("");

  // Allocation Modal State
  const [selectedRepForAllocation, setSelectedRepForAllocation] = useState<SalesRep | null>(null);
  const [showAllocationModal, setShowAllocationModal] = useState(false);

  // Cash Handover / Settlement Modal State
  const [selectedRepForHandover, setSelectedRepForHandover] = useState<SalesRep | null>(null);
  const [showHandoverModal, setShowHandoverModal] = useState(false);

  // CommonViewModal State
  const [selectedRepForView, setSelectedRepForView] = useState<SalesRep | null>(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [loadingViewCustomers, setLoadingViewCustomers] = useState(false);
  const [viewAllocatedCustomers, setViewAllocatedCustomers] = useState<
    { allocationId: string; allocatedDate: string; status: string; customer: AllocatedCustomer }[]
  >([]);
  const [customerSearchTerm, setCustomerSearchTerm] = useState("");

  // Delete Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // ── Alphabetical Sorting with localStorage persistence ───────────────────
  const [sortOrder, setSortOrder] = useState<SortOrder>(() => {
    try {
      const saved = localStorage.getItem(SORT_STORAGE_KEY);
      if (saved === "asc" || saved === "desc") return saved;
    } catch (_) {}
    return "default";
  });

  const toggleSortOrder = useCallback(() => {
    setSortOrder((prev) => {
      let next: SortOrder = "default";
      if (prev === "default") next = "asc";
      else if (prev === "asc") next = "desc";
      else next = "default";
      try {
        localStorage.setItem(SORT_STORAGE_KEY, next);
      } catch (_) {}
      return next;
    });
    setCurrentPage(1);
  }, []);

  // Shortcut key (Alt+S) to toggle alphabetical sort (F6 is handled by usePageShortcuts)
  useEffect(() => {
    const handleSortShortcut = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      if (e.altKey && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        toggleSortOrder();
      }
    };
    window.addEventListener("keydown", handleSortShortcut);
    return () => window.removeEventListener("keydown", handleSortShortcut);
  }, [toggleSortOrder]);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const cacheKey = `${CACHE_PREFIX}${currentPage}:${ITEMS_PER_PAGE}:${debouncedSearch}:${statusFilter}:${regionFilter}:${sortOrder}`;

  const fetcher = useCallback(
    async (_signal: AbortSignal) => {
      const res = await salesRepService.fetchAll({
        page: currentPage,
        pageSize: ITEMS_PER_PAGE,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        region: regionFilter || undefined,
        sortBy: sortOrder !== "default" ? "fullName" : undefined,
        sortOrder: sortOrder !== "default" ? sortOrder : undefined,
      });
      return { data: res.data || [], total: res.total || 0 };
    },
    [currentPage, debouncedSearch, statusFilter, regionFilter, sortOrder]
  );

  const { data, total, loading, refresh } = useListCache({
    cacheKey,
    socketModule: "salesRep",
    fetcher,
    enabled: canView,
  });

  const salesReps = data || [];
  const totalPages = Math.ceil((total || 0) / ITEMS_PER_PAGE);

  const { focusedIndex, setFocusedIndex } = useTableKeyboardNav({
    count: salesReps.length,
    onEnter: (i) => salesReps[i] && handleOpenView(salesReps[i]),
    onEdit: (i) => salesReps[i] && canEdit && navigate(`/sales-reps/edit/${salesReps[i].id}`),
    containerRef: tableRef,
  });

  usePageShortcuts({
    onRefresh: () => {
      markStaleByPrefix(CACHE_PREFIX);
      refresh();
    },
    onSort: () => toggleSortOrder(),
    onDelete: () => {
      if (canDelete && salesReps[focusedIndex]) {
        triggerDelete(salesReps[focusedIndex].id);
      }
    },
    onNew: () => canCreate && navigate("/sales-reps/create"),
    onExport: () => {
      const exportBtn = document.querySelector<HTMLButtonElement>("[data-export-btn], button:has(svg):has(span)");
      exportBtn?.click();
    },
  });


  const handleOpenAllocation = (rep: SalesRep) => {
    setSelectedRepForAllocation(rep);
    setShowAllocationModal(true);
  };

  const handleCloseAllocation = () => {
    setShowAllocationModal(false);
    setSelectedRepForAllocation(null);
  };

  const handleOpenView = async (rep: SalesRep) => {
    setSelectedRepForView(rep);
    setViewAllocatedCustomers([]);
    setCustomerSearchTerm("");
    setShowViewModal(true);
    setLoadingViewCustomers(true);
    try {
      const res = await salesRepService.fetchById(rep.id);
      setViewAllocatedCustomers(res.allocatedCustomers || []);
    } catch {
      setViewAllocatedCustomers([]);
    } finally {
      setLoadingViewCustomers(false);
    }
  };

  const handleCloseView = () => {
    setShowViewModal(false);
    setSelectedRepForView(null);
    setViewAllocatedCustomers([]);
    setCustomerSearchTerm("");
  };

  const filteredViewCustomers = useMemo(() => {
    if (!customerSearchTerm.trim()) return viewAllocatedCustomers;
    const q = customerSearchTerm.toLowerCase().trim();
    return viewAllocatedCustomers.filter(({ customer }) => {
      if (!customer) return false;
      return (
        (customer.firmName || "").toLowerCase().includes(q) ||
        (customer.displayName || "").toLowerCase().includes(q) ||
        (customer.customerCode || "").toLowerCase().includes(q) ||
        (customer.city || "").toLowerCase().includes(q) ||
        (customer.state || "").toLowerCase().includes(q)
      );
    });
  }, [viewAllocatedCustomers, customerSearchTerm]);

  const handleAllocationUpdated = () => {
    markStaleByPrefix(CACHE_PREFIX);
    refresh();
  };

  const triggerDelete = (id: string) => {
    setItemToDelete(id);
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!itemToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      await salesRepService.delete(itemToDelete);
      toast.success("Sales Rep deleted successfully!");
      setShowDeleteModal(false);
      setItemToDelete(null);
      markStaleByPrefix(CACHE_PREFIX);
      refresh();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to delete Sales Rep");
    } finally {
      setIsDeleting(false);
    }
  };

  // Export CSV definition
  const fetchForExport = useCallback(async () => {
    const res = await salesRepService.fetchAll({
      page: 1,
      pageSize: 10000,
      search: debouncedSearch || undefined,
      status: statusFilter || undefined,
      region: regionFilter || undefined,
    });
    return res.data || [];
  }, [debouncedSearch, statusFilter, regionFilter]);

  const csvColumns = useMemo(
    () => [
      { header: "Rep Code", accessor: (r: SalesRep) => r.repCode },
      { header: "Employee Code", accessor: (r: SalesRep) => r.employee?.empCode || "" },
      { header: "Employee Name", accessor: (r: SalesRep) => r.employee?.fullName || "" },
      { header: "Contact", accessor: (r: SalesRep) => r.employee?.mobile || "" },
      { header: "Region", accessor: (r: SalesRep) => r.region || "" },
      { header: "Assigned Areas", accessor: (r: SalesRep) => (r.assignedAreas || []).join(", ") },
      { header: "Allocated Customers", accessor: (r: SalesRep) => r.allocatedCustomerCount || 0 },
      { header: "Total Cash (₹)", accessor: (r: SalesRep) => Number(r.cashAndUpiAmount ?? 0).toFixed(2) },
      { header: "Cheque (₹)", accessor: (r: SalesRep) => Number(r.chequeAmount || 0).toFixed(2) },
      { header: "Bank Transfer (₹)", accessor: (r: SalesRep) => Number(r.bankTransferAmount || 0).toFixed(2) },
      { header: "Total Collected (₹)", accessor: (r: SalesRep) => Number(r.totalCollectedAmount || 0).toFixed(2) },
      { header: "Status", accessor: (r: SalesRep) => r.status },
    ],
    []
  );

  // Summary Metrics Across Loaded Sales Reps
  const summaryStats = useMemo(() => {
    let cashAndUpi = 0;
    let cheque = 0;
    let bankTransfer = 0;
    let totalCollected = 0;

    salesReps.forEach((r) => {
      cashAndUpi += Number(r.cashAndUpiAmount ?? 0);
      cheque += Number(r.chequeAmount || 0);
      bankTransfer += Number(r.bankTransferAmount || 0);
      totalCollected += Number(r.totalCollectedAmount || 0);
    });

    return {
      cashAndUpi,
      cheque,
      bankTransfer,
      totalCollected,
    };
  }, [salesReps]);

  // Table Columns
  const columns: DataTableColumn<SalesRep>[] = [
    {
      header: "#",
      width: "55px",
      align: "center",
      render: (_rep, idx) => (
        <span className="text-xs text-ink-subtle font-mono">
          {(currentPage - 1) * ITEMS_PER_PAGE + idx + 1}
        </span>
      ),
    },
    {
      header: "SALES REP",
      headerNode: (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleSortOrder();
          }}
          title={`Sort Alphabetically: ${
            sortOrder === "default"
              ? "Default Order"
              : sortOrder === "asc"
              ? "A to Z (Ascending)"
              : "Z to A (Descending)"
          } (Click or press F6 / Alt+S)`}
          className="flex items-center gap-1.5 cursor-pointer select-none group/sort bg-transparent border-none p-0 text-inherit font-inherit uppercase tracking-[1.5px] outline-none hover:opacity-90 transition-opacity"
        >
          <span className={sortOrder !== "default" ? "text-primary font-black" : "group-hover/sort:text-ink transition-colors"}>
            SALES REP
          </span>
          <span
            className={`inline-flex items-center justify-center w-4 h-4 rounded transition-all duration-200 ${
              sortOrder === "asc" || sortOrder === "desc"
                ? "bg-primary/20 text-primary scale-110"
                : "text-ink-subtle/60 group-hover/sort:text-ink group-hover/sort:bg-card-2"
            }`}
          >
            {sortOrder === "asc" ? (
              <FaArrowUp size={10} />
            ) : sortOrder === "desc" ? (
              <FaArrowDown size={10} />
            ) : (
              <FaSort size={10} />
            )}
          </span>
          {sortOrder !== "default" && (
            <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-primary text-white tracking-tighter shadow-xs">
              {sortOrder === "asc" ? "A-Z" : "Z-A"}
            </span>
          )}
        </button>
      ),
      width: "minmax(180px, 1.4fr)",
      render: (rep) => (
        <div className="flex flex-col py-1">
          <span className="font-semibold text-xs text-ink">{rep.employee?.fullName || "—"}</span>
          <div className="flex items-center gap-2 text-[11px] text-ink-subtle mt-0.5">
            {rep.employee?.empCode && (
              <span className="font-mono text-ink-muted">{rep.employee.empCode}</span>
            )}
            {rep.employee?.mobile && (
              <span>&bull; {rep.employee.mobile}</span>
            )}
          </div>
        </div>
      ),
    },
    {
      header: "ASSIGNED AREAS",
      width: "minmax(160px, 1.3fr)",
      render: (rep) => {
        const areas = Array.isArray(rep.assignedAreas) ? rep.assignedAreas : [];
        return (
          <div className="flex flex-col gap-0.5 py-1">
            {rep.region && (
              <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <FaMapMarkedAlt className="text-primary/80 shrink-0" size={12} /> {rep.region}
              </span>
            )}
            {areas.length > 0 ? (
              <span className="text-xs text-ink-subtle">
                {areas.join(", ")}
              </span>
            ) : (
              <span className="text-xs text-ink-subtle italic">No areas specified</span>
            )}
          </div>
        );
      },
    },
    {
      header: "CUSTOMERS",
      width: "minmax(90px, 0.7fr)",
      align: "center",
      render: (rep) => {
        const count = rep.allocatedCustomerCount || 0;
        return (
          <span className="font-semibold text-xs text-ink font-mono">
            {count}
          </span>
        );
      },
    },
    {
      header: "TOTAL CASH",
      width: "minmax(130px, 1fr)",
      align: "right",
      render: (rep) => {
        const amt = Number(rep.cashAndUpiAmount ?? rep.inHandBalance ?? 0);
        return (
          <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
            ₹{amt.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </span>
        );
      },
    },
    /*
    {
      header: "CHEQUE",
      width: "minmax(110px, 0.9fr)",
      align: "right",
      render: (rep) => {
        const amt = Number(rep.chequeAmount || 0);
        return (
          <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-400">
            ₹{amt.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </span>
        );
      },
    },
    {
      header: "BANK TRANSFER",
      width: "minmax(120px, 0.95fr)",
      align: "right",
      render: (rep) => {
        const amt = Number(rep.bankTransferAmount || 0);
        return (
          <span className="font-mono text-xs font-bold text-sky-700 dark:text-sky-400">
            ₹{amt.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </span>
        );
      },
    },
    {
      header: "TOTAL COLLECTED",
      width: "minmax(130px, 1fr)",
      align: "right",
      render: (rep) => {
        const amt = Number(rep.totalCollectedAmount || 0);
        return (
          <span className="font-mono text-xs font-bold text-primary">
            ₹{amt.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </span>
        );
      },
    },
    */
    {
      header: "STATUS",
      width: "minmax(90px, 0.7fr)",
      align: "center",
      render: (rep) => <StatusBadge status={(rep.status || "Active").toUpperCase()} />,
    },
    {
      header: "ACTIONS",
      width: "minmax(180px, 1.2fr)",
      align: "center",
      render: (rep) => (
        <div className="flex items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {canViewDailyLog && (
            <IconButton
              icon={FaClipboardList}
              variant="info"
              title="Daily Route & Collection Sheet"
              onClick={() => navigate(`/sales-reps/${rep.id}/daily-log`)}
            />
          )}
          <IconButton
            icon={FaBook}
            variant="warning"
            title="View Sales Rep Ledger Statement"
            onClick={() => {
              if (rep.ledgerId) {
                navigate(`/accounts/ledger-statement?fmt=std&mode=one&acc=${rep.ledgerId}`);
              } else {
                navigate(`/accounts/ledger-statement?fmt=std&mode=group&grp=Sales%20Representatives`);
              }
            }}
          />
          {canEdit && (
            <IconButton
              icon={FaMoneyBillWave}
              variant="success"
              title="Transfer / Handover Cash"
              onClick={() => {
                setSelectedRepForHandover(rep);
                setShowHandoverModal(true);
              }}
            />
          )}
          {canView && (
            <ViewButton
              title="View Sales Rep & Customers"
              onClick={() => handleOpenView(rep)}
            />
          )}
          {canEdit && (
            <IconButton
              icon={FaUsersCog}
              variant="primary"
              title="Allocate Customers"
              onClick={() => handleOpenAllocation(rep)}
            />
          )}
          {canEdit && (
            <EditButton onClick={() => navigate(`/sales-reps/edit/${rep.id}`)} />
          )}
          {canDelete && (
            <DeleteButton onClick={() => triggerDelete(rep.id)} />
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="w-full">
      <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden">
        {/* Page Header */}
        <div className="shrink-0 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 px-5 py-3.5 border-b border-line">
          <div>
            <h2 className="text-base font-bold text-ink">Sales Rep Management</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 relative">
            {/* Compact Total Cash (In-Hand) Metric Pill */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 shadow-2xs">
              <FaReceipt className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Total Cash:
                </span>
                <span className="text-xs sm:text-sm font-black font-mono">
                  ₹{summaryStats.cashAndUpi.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {canExport && (
              <ExportCSVButton
                fetchData={fetchForExport}
                columns={csvColumns}
                filename="Sales_Reps_List"
                text="Export"
              />
            )}

            {canCreate && (
              <CustomButton
                text="Add Sales Rep"
                icon={FaPlus}
                onClick={() => navigate("/sales-reps/create")}
              />
            )}
          </div>
        </div>

        {/* Table View */}
        <div
          ref={tableRef}
          tabIndex={0}
          data-table-nav
          onKeyDown={(e) => {
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
            const rep = salesReps[focusedIndex];
            if (!rep) return;
            if (e.key === "a" || e.key === "A") {
              e.preventDefault();
              handleOpenAllocation(rep);
            } else if (e.key === "v" || e.key === "V") {
              e.preventDefault();
              handleOpenView(rep);
            } else if (e.key === "Delete") {
              e.preventDefault();
              if (canDelete) triggerDelete(rep.id);
            }
          }}
          className="p-0 outline-none"
        >
          <DataTable
            data={salesReps}
            rowKey={(rep) => rep.id}
            loading={loading}
            emptyMessage="No sales reps found."
            rowClassName={(_rep, idx) =>
              idx === focusedIndex ? "bg-primary/8" : ""
            }
            onRowClick={(rep, idx) => {
              setFocusedIndex(idx);
              tableRef.current?.focus({ preventScroll: true });
              handleOpenView(rep);
            }}
            pagination={
              totalPages > 1
                ? {
                    currentPage,
                    totalPages,
                    totalItems: total,
                    pageSize: ITEMS_PER_PAGE,
                    onPageChange: (p) => {
                      setCurrentPage(p);
                      setFocusedIndex(0);
                    },
                  }
                : undefined
            }
            columns={columns}
          />
        </div>
      </div>

      {/* Sales Rep View Modal using standard CommonViewModal directly */}
      <CommonViewModal
        show={showViewModal}
        onHide={handleCloseView}
        modalTitle="Sales Representative Profile"
        avatarText={
          selectedRepForView
            ? (selectedRepForView.employee?.fullName || selectedRepForView.repCode || "S")
                .charAt(0)
                .toUpperCase()
            : "S"
        }
        headerTitle={selectedRepForView?.employee?.fullName || selectedRepForView?.repCode || ""}
        headerSubtitle={
          selectedRepForView
            ? selectedRepForView.employee?.role?.name || "Sales Representative"
            : ""
        }
        statusNode={
          selectedRepForView ? (
            <StatusBadge status={(selectedRepForView.status || "Active").toUpperCase()} />
          ) : undefined
        }
        size="xl"
        sections={
          selectedRepForView
            ? [
                {
                  title: "Representative Details",
                  fields: [
                    {
                      label: "Employee Name",
                      value: selectedRepForView.employee?.fullName || "—",
                    },
                    {
                      label: "Role",
                      value: (
                        <span className="font-semibold text-primary">
                          {selectedRepForView.employee?.role?.name || "Sales Representative"}
                        </span>
                      ),
                    },
                    {
                      label: "Mobile / Phone",
                      value: selectedRepForView.employee?.mobile || "—",
                    },
                    {
                      label: "Email",
                      value: selectedRepForView.employee?.email || "—",
                    },
                    {
                      label: "Region / Territory",
                      value: selectedRepForView.region || "—",
                    },
                    {
                      label: "Allocated Customers",
                      value: (
                        <span className="font-bold text-ink">
                          {viewAllocatedCustomers.length}
                        </span>
                      ),
                    },
                    {
                      label: "Remarks",
                      value: selectedRepForView.remarks || "—",
                    },
                  ],
                },
                {
                  title: "Assigned Areas & Cities",
                  fields: [
                    {
                      label: "Coverage Areas",
                      value:
                        Array.isArray(selectedRepForView.assignedAreas) &&
                        selectedRepForView.assignedAreas.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 py-1">
                            {selectedRepForView.assignedAreas.map((area, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/25"
                              >
                                <FaMapMarkedAlt className="text-[10px]" />
                                {area}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="italic text-ink-subtle text-xs">No areas specified</span>
                        ),
                    },
                  ],
                },
              ]
            : []
        }
        customContent={
          selectedRepForView && (
            <div className="mt-4 border-t border-line pt-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <span className="text-xs sm:text-sm font-bold text-ink uppercase tracking-wider">
                  Allocated Customers ({viewAllocatedCustomers.length})
                </span>
                {viewAllocatedCustomers.length > 0 && (
                  <div className="w-full sm:w-64">
                    <SearchInput
                      value={customerSearchTerm}
                      onChange={(e) => setCustomerSearchTerm(e.target.value)}
                      placeholder="Search customers..."
                      fullWidthOnMobileOnly={false}
                    />
                  </div>
                )}
              </div>

              {loadingViewCustomers ? (
                <div className="p-8 text-center text-xs text-ink-subtle flex flex-col items-center gap-2">
                  <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span>Loading allocated customer details...</span>
                </div>
              ) : viewAllocatedCustomers.length === 0 ? (
                <div className="p-6 text-center rounded-xl bg-card-2 border border-line-soft text-ink-subtle text-xs">
                  <p className="font-semibold text-ink mb-1">No customers currently allocated</p>
                  <p className="text-[11px]">Use the Customer Allocation tool to assign customers.</p>
                </div>
              ) : filteredViewCustomers.length === 0 ? (
                <div className="p-4 text-center text-ink-subtle text-xs bg-card-2 rounded-lg border border-line-soft">
                  No allocated customers matching &quot;{customerSearchTerm}&quot;
                </div>
              ) : (
                <div className="max-h-[300px] overflow-y-auto border border-line-soft rounded-xl divide-y divide-line-soft bg-card-2/50">
                  {filteredViewCustomers.map(({ allocationId, customer }, idx) => {
                    if (!customer) return null;
                    return (
                      <div
                        key={allocationId || customer.id || idx}
                        className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-card-2 transition-colors text-xs"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                            {idx + 1}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-ink truncate">
                                {customer.firmName || customer.displayName}
                              </span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-card border border-line-soft text-ink-subtle">
                                {customer.customerCode}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-ink-subtle mt-0.5 flex-wrap">
                              {customer.city && (
                                <span>{customer.city}{customer.state ? `, ${customer.state}` : ""}</span>
                              )}
                              {customer.mobile && (
                                <span>&bull; {typeof customer.mobile === "string" ? customer.mobile : customer.mobile?.number}</span>
                              )}
                              {customer.customerType && (
                                <span className="px-1.5 py-0.2 rounded text-[10px] bg-sky-500/10 text-sky-400">
                                  {customer.customerType}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 self-end sm:self-center text-right">
                          {customer.outstandingAmount !== undefined && customer.outstandingAmount !== null && (
                            <div className="flex flex-col text-right">
                              <span className="text-[10px] text-ink-subtle uppercase">Outstanding</span>
                              <span className="font-mono font-bold text-ink text-xs">
                                ₹{Number(customer.outstandingAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          )}
                          {customer.status && <StatusBadge status={customer.status.toUpperCase()} />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )
        }
      />

      {/* Customer Allocation Modal */}
      <CustomerAllocationModal
        show={showAllocationModal}
        salesRep={selectedRepForAllocation}
        onClose={handleCloseAllocation}
        onUpdated={handleAllocationUpdated}
      />

      {/* Cash Handover / Settlement Modal */}
      <SalesRepHandoverModal
        show={showHandoverModal}
        salesRep={selectedRepForHandover}
        onClose={() => {
          setShowHandoverModal(false);
          setSelectedRepForHandover(null);
        }}
        onSuccess={() => {
          markStaleByPrefix(CACHE_PREFIX);
          refresh();
        }}
      />

      {/* Delete Confirmation Modal */}
      <CommonConfirmModal
        show={showDeleteModal}
        onHide={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteConfirm}
        title="Confirm Delete"
        message="Are you sure you want to delete this Sales Rep? Any customer allocations for this rep will also be unassigned."
        confirmText={isDeleting ? "Deleting..." : "Delete"}
        confirmVariant="danger"
      />
    </div>
  );
};

export default SalesRepListPage;
