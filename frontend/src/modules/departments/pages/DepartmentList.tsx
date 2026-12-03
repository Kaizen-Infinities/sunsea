import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useInfiniteList } from "../../../hooks/useInfiniteList";
import { usePageShortcuts } from "../../../hooks/usePageShortcuts";
import { useTableKeyboardNav } from "../../../hooks/useTableKeyboardNav";
import { useFormKeyboardNav } from "../../../hooks/useFormKeyboardNav";
import { useFormShortcuts } from "../../../hooks/useFormShortcuts";
import { useDirtyNavGuard } from "../../../hooks/useDirtyNavGuard";
import { useSearchParams } from "react-router-dom";
import { FaPlus, FaSave, FaEraser, FaSort, FaArrowUp, FaArrowDown } from "react-icons/fa";
import { toast } from "react-toastify";
import ViewButton from "../../../components/ui/viewbutton/ViewButton";
import EditButton from "../../../components/ui/EditButton/EditButton";
import DeleteButton from "../../../components/ui/DeleteButton/DeleteButton";
import CustomButton from "../../../components/ui/Button/Button";
import TextInput from "../../../components/form/TextInput/TextInput";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import CommonViewModal from "../../../components/ui/CommonViewModal/CommonViewModal";
import CommonConfirmModal from "../../../components/ui/CommonConfirmModal/CommonConfirmModal";
import { useDepartments } from "../../../hooks/useDepartments";
import { usePermission } from "../../../hooks/usePermission";
import ExportCSVButton from "../../../components/ui/ExportCSVButton/ExportCSVButton";
import { departmentService } from "../../../services/departmentService";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import CommonModal from "../../../components/ui/Modal/CommonModal";
import RecordAuditInfo, { type AuditData } from "../../../components/ui/RecordAuditInfo/RecordAuditInfo";

type SortOrder = "default" | "asc" | "desc";
const SORT_STORAGE_KEY = "sunsea_department_sort_name";

const DepartmentList: React.FC = () => {
    const { addDepartment, editDepartment, removeDepartment } = useDepartments();
    const { can } = usePermission();
    const canCreateDepartment = can("departments.create");
    const canEditDepartment = can("departments.edit");
    const canDeleteDepartment = can("departments.delete");
    const canViewDepartment = can("departments.view");
    const canExportDepartment = can("departments.export");

    const [searchParams, setSearchParams] = useSearchParams();
    const [searchTerm, setSearchTerm] = useState("");
    const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
    const [showFormModal, setShowFormModal] = useState(false);
    const [showViewModal, setShowViewModal] = useState(false);
    const [editMode, setEditMode] = useState(false);
    const [selectedDept, setSelectedDept] = useState<any>(null);
    const [auditInfo, setAuditInfo] = useState<AuditData | null>(null);

    // Custom confirm delete state
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deptToDelete, setDeptToDelete] = useState<number | null>(null);

    // Discard / Save Changes Modal State
    const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const [formErrors, setFormErrors] = useState<{ name?: string }>({});

    const tableRef = useRef<HTMLDivElement>(null);
    const formRef = useRef<HTMLFormElement>(null);
    const handleFormKeyDown = useFormKeyboardNav(formRef);
    const lastFocusedElementRef = useRef<HTMLElement | null>(null);

    const [formData, setFormData] = useState({
        id: "",
        code: "",
        name: "",
        description: "",
    });

    const [originalFormData, setOriginalFormData] = useState({
        id: "",
        code: "",
        name: "",
        description: "",
    });

    const isDirty = useMemo(() => {
        if (!showFormModal) return false;
        return (
            formData.name.trim() !== originalFormData.name.trim() ||
            formData.description.trim() !== originalFormData.description.trim()
        );
    }, [showFormModal, formData, originalFormData]);

    const isDirtyRef = useRef(isDirty);
    useEffect(() => { isDirtyRef.current = isDirty; }, [isDirty]);

    const saveConfirmOpenRef = useRef(saveConfirmOpen);
    useEffect(() => { saveConfirmOpenRef.current = saveConfirmOpen; }, [saveConfirmOpen]);

    // â”€â”€ Alphabetical Sorting with localStorage persistence â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
    }, []);

    // Shortcut key (F6 or Alt+S) to toggle alphabetical sort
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

    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedSearchTerm(searchTerm);
        }, 500);
        return () => clearTimeout(handler);
    }, [searchTerm]);

    const { items: departments, total, loading, loadMore, loadingMore, hasMore, refresh } = useInfiniteList<any>({
        fetcher: useCallback((page: number, pageSize: number) =>
            departmentService.fetchAll({
                page,
                limit: pageSize,
                search: debouncedSearchTerm || undefined,
                sortBy: sortOrder !== "default" ? "name" : undefined,
                sortOrder: sortOrder !== "default" ? sortOrder : undefined,
            }).then((res: any) => {
                const list = Array.isArray(res) ? res : (res?.data || []);
                const totalCount = Array.isArray(res) ? res.length : (res?.total ?? list.length);
                return { data: list, total: totalCount };
            }),
            [debouncedSearchTerm, sortOrder]
        ),
        resetKey: `${debouncedSearchTerm}:${sortOrder}`,
        socketModule: "department",
        enabled: canViewDepartment,
    });

    const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchTerm(e.target.value);
    };

    // Departments are sorted on the backend before pagination
    const sortedDepartments = departments;

    const handleOpenAdd = () => {
        setEditMode(false);

        // Generate sequential code (e.g., DEPT_001)
        const deptCodes = departments
            .map((d: any) => d.code)
            .filter((code: string) => code && code.startsWith("DEPT_"));

        let nextNumber = 1;
        if (deptCodes.length > 0) {
            const numbers = deptCodes.map((code: string) => {
                const parts = code.split("_");
                return parts.length > 1 ? parseInt(parts[1], 10) : 0;
            }).filter((num: number) => !isNaN(num));

            if (numbers.length > 0) {
                nextNumber = Math.max(...numbers) + 1;
            }
        } else if (departments.length > 0) {
            const ids = departments.map((d: any) => Number(d.id)).filter((n: number) => !isNaN(n));
            nextNumber = ids.length > 0 ? Math.max(...ids) + 1 : 1;
        } else if (total) {
            nextNumber = total + 1;
        }
        const nextCode = `DEPT_${nextNumber.toString().padStart(3, '0')}`;

        const initialData = { id: "", code: nextCode, name: "", description: "" };
        setFormData(initialData);
        setOriginalFormData(initialData);
        setFormErrors({});
        setAuditInfo(null);
        setShowFormModal(true);
    };

    // Lets the "Add Department" sidebar link open the create modal directly.
    useEffect(() => {
        if (searchParams.get("action") === "add") {
            handleOpenAdd();
            searchParams.delete("action");
            setSearchParams(searchParams, { replace: true });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams]);

    const handleOpenEdit = useCallback((dept: any) => {
        setEditMode(true);
        const editData = {
            id: String(dept.id),
            code: dept.code || `DEPT_${String(dept.id).padStart(3, '0')}`,
            name: dept.name || "",
            description: dept.description || "",
        };
        setFormData(editData);
        setOriginalFormData(editData);
        setFormErrors({});
        setAuditInfo({
            createdAt: dept.createdAt,
            createdBy: dept.createdUserName || dept.createdBy,
            editHistory: dept.editHistory,
        });
        setShowFormModal(true);

        departmentService.getById(Number(dept.id)).then((fullDept: any) => {
            if (fullDept) {
                setAuditInfo({
                    createdAt: fullDept.createdAt,
                    createdBy: fullDept.createdUserName || fullDept.createdBy,
                    editHistory: fullDept.editHistory,
                });
            }
        }).catch(() => {});
    }, []);

    const handleOpenView = useCallback((dept: any) => {
        setSelectedDept(dept);
        setShowViewModal(true);
    }, []);

    const handleCloseViewModal = useCallback(() => {
        setShowViewModal(false);
        setSelectedDept(null);
        setTimeout(() => tableRef.current?.focus({ preventScroll: true }), 100);
    }, []);

    const handleForceCloseFormModal = useCallback(() => {
        setShowFormModal(false);
        setSaveConfirmOpen(false);
        setFormErrors({});
        setTimeout(() => tableRef.current?.focus({ preventScroll: true }), 100);
    }, []);

    const handleResume = useCallback(() => {
        setSaveConfirmOpen(false);
        if (resetRef.current) { const r = resetRef.current; proceedRef.current = null; resetRef.current = null; r(); }
        setTimeout(() => {
            if (lastFocusedElementRef.current && typeof lastFocusedElementRef.current.focus === "function") {
                lastFocusedElementRef.current.focus();
            } else {
                const firstInput = formRef.current?.querySelector<HTMLElement>(
                    "input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled])"
                );
                firstInput?.focus();
            }
        }, 50);
    }, []);

    const handleDiscard = useCallback(() => {
        setSaveConfirmOpen(false);
        if (proceedRef.current) { const p = proceedRef.current; proceedRef.current = null; resetRef.current = null; p(); return; }
        handleForceCloseFormModal();
    }, [handleForceCloseFormModal]);

    // Ref to remember blocker's proceed()/reset() from the current block-attempt
    // so the existing discard modal can drive them from its buttons.
    const proceedRef = useRef<(() => void) | null>(null);
    const resetRef = useRef<(() => void) | null>(null);
    useDirtyNavGuard(isDirty, (proceed, reset) => {
      proceedRef.current = proceed;
      resetRef.current = reset;
      setSaveConfirmOpen(true);
    });

    const handleRequestCloseFormModal = useCallback(() => {
        if (saveConfirmOpenRef.current) {
            handleResume();
            return;
        }
        if (isDirtyRef.current) {
            lastFocusedElementRef.current = document.activeElement as HTMLElement | null;
            setSaveConfirmOpen(true);
        } else {
            handleForceCloseFormModal();
        }
    }, [handleResume, handleForceCloseFormModal]);

    const triggerDelete = useCallback((id: number) => {
        setDeptToDelete(id);
        setShowDeleteModal(true);
    }, []);

    // â”€â”€ Table keyboard navigation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const { focusedIndex, setFocusedIndex } = useTableKeyboardNav({
        count: sortedDepartments.length,
        onEnter: (i) => {
            const dept = sortedDepartments[i];
            if (dept && canViewDepartment) handleOpenView(dept);
        },
        onEdit: (i) => {
            const dept = sortedDepartments[i];
            if (dept && canEditDepartment) handleOpenEdit(dept);
        },
        containerRef: tableRef,
    });

    usePageShortcuts({
        onRefresh: () => refresh(),
        onSort: () => toggleSortOrder(),
        onDelete: () => {
            const currentDept = sortedDepartments[focusedIndex];
            if (currentDept && canDeleteDepartment) {
                triggerDelete(currentDept.id);
            } else if (canDeleteDepartment) {
                setShowDeleteModal(true);
            }
        },
        onNew: () => canCreateDepartment && handleOpenAdd(),
        onExport: () => {
            const exportBtn = document.querySelector<HTMLButtonElement>("[data-export-btn], button:has(svg):has(span)");
            exportBtn?.click();
        },
    });

    // Auto-focus Department Name field when Form Modal opens
    useEffect(() => {
        if (showFormModal) {
            const timer = setTimeout(() => {
                const nameInput = formRef.current?.querySelector<HTMLInputElement>('input[name="name"]');
                nameInput?.focus();
                nameInput?.select();
            }, 100);
            return () => clearTimeout(timer);
        }
    }, [showFormModal]);

    const fetchDepartmentsForExport = useCallback(async () => {
        const res = await departmentService.fetchAll({ page: 1, limit: 100000 });
        const list = res?.data || (Array.isArray(res) ? res : []);
        return Array.isArray(list) ? list : [];
    }, []);

    const { csvColumns, csvFilename } = useMemo(() => {
        const columns = [
            { header: "Department Name", accessor: (item: any) => item.name || "" },
            { header: "Description", accessor: (item: any) => item.description || "" },
        ];
        return {
            csvColumns: columns,
            csvFilename: `Department_List_${new Date().toISOString().split("T")[0]}.csv`,
        };
    }, []);

    const handleDeleteConfirm = async () => {
        if (deptToDelete !== null && !isDeleting) {
            setIsDeleting(true);
            try {
                await removeDepartment(deptToDelete);
                refresh();
                toast.success("Department deleted successfully!");
            } catch (err: any) {
                const errorMessage = typeof err === 'string' ? err : err?.message || "Failed to delete department";
                toast.error(errorMessage);
            } finally {
                setShowDeleteModal(false);
                setDeptToDelete(null);
                setIsDeleting(false);
                setTimeout(() => tableRef.current?.focus({ preventScroll: true }), 100);
            }
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value,
        }));
        if (formErrors[name as keyof typeof formErrors]) {
            setFormErrors(prev => ({
                ...prev,
                [name]: undefined,
            }));
        }
    };

    const validateForm = useCallback(() => {
        const errors: { name?: string } = {};
        const name = formData.name.trim();

        if (!name) {
            errors.name = "Department name is required.";
        } else if (name.length < 3) {
            errors.name = "Department name must be at least 3 characters.";
        } else if (name.length > 100) {
            errors.name = "Department name must be under 100 characters.";
        } else if (
            departments.some(
                d =>
                    d.name.toLowerCase() === name.toLowerCase() &&
                    String(d.id) !== formData.id
            )
        ) {
            errors.name = "This department name already exists.";
        }

        setFormErrors(errors);
        if (Object.keys(errors).length > 0) {
            const el = formRef.current?.querySelector<HTMLElement>('input[name="name"]');
            el?.focus();
            return false;
        }
        return true;
    }, [formData, departments]);

    const submitForm = useCallback(async () => {
        if (!validateForm() || isSubmitting || loading) {
            return;
        }
        setIsSubmitting(true);

        try {
            if (editMode) {
                await editDepartment(Number(formData.id), { name: formData.name.trim(), description: formData.description.trim() || null });
                toast.success("Department updated successfully!");
            } else {
                await addDepartment({ name: formData.name.trim(), description: formData.description.trim() || null });
                toast.success("Department created successfully!");
            }
            refresh();
            handleForceCloseFormModal();
        } catch (err: any) {
            const errorMessage = typeof err === 'string' ? err : err?.message || "Operation failed";
            toast.error(errorMessage);
        } finally {
            setIsSubmitting(false);
        }
    }, [validateForm, isSubmitting, loading, editMode, formData, editDepartment, addDepartment, handleForceCloseFormModal]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await submitForm();
    };

    // Save action from the Discard confirmation popup
    const handleSaveFromModal = useCallback(() => {
        setSaveConfirmOpen(false);
        setTimeout(() => {
            const isValid = validateForm();
            if (!isValid) {
                toast.error("Please fill all required fields.");
                return;
            }
            submitForm();
        }, 150);
    }, [validateForm, submitForm]);

    // Global form shortcuts integration (F2 / F9) when modal is open
    useFormShortcuts({
        onSave: () => {
            if (showFormModal && !saveConfirmOpen) {
                submitForm();
            }
        },
    });

    // Ctrl+S shortcut support inside modal
    useEffect(() => {
        if (!showFormModal || saveConfirmOpen) return;
        const handleCtrlS = (e: KeyboardEvent) => {
            if (e.ctrlKey && (e.key === "s" || e.key === "S")) {
                e.preventDefault();
                e.stopPropagation();
                submitForm();
            }
        };
        window.addEventListener("keydown", handleCtrlS, { capture: true });
        return () => window.removeEventListener("keydown", handleCtrlS, { capture: true });
    }, [showFormModal, saveConfirmOpen, submitForm]);

    const columns: DataTableColumn<any>[] = [
        {
            header: "#",
            render: (_, index) => <span className="text-ink-subtle font-mono text-xs">{String(index + 1).padStart(2, '0')}</span>,
            width: "50px",
            align: "center"
        },
        {
            header: "DEPARTMENT NAME",
            accessor: "name",
            width: "minmax(160px, 1.2fr)",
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
                    } (Click or press F6)`}
                    className="flex items-center gap-1.5 cursor-pointer select-none group/sort bg-transparent border-none p-0 text-inherit font-inherit uppercase tracking-[1.5px] outline-none hover:opacity-90 transition-opacity"
                >
                    <span className={sortOrder !== "default" ? "text-primary font-black" : "group-hover/sort:text-ink transition-colors"}>
                        DEPARTMENT NAME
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
            render: (dept) => (
                <span className="block truncate font-medium text-ink" title={dept.name}>{dept.name}</span>
            ),
        },
        {
            header: "Description",
            accessor: "description",
            width: "minmax(180px, 2fr)",
            render: (dept) => (
                <span className="block truncate text-ink-muted" title={dept.description || "N/A"}>{dept.description || "N/A"}</span>
            ),
        },
        {
            header: "Actions",
            width: "120px",
            render: (dept) => (
                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {canViewDepartment && <ViewButton onClick={() => handleOpenView(dept)} />}
                    {canEditDepartment && (<EditButton onClick={() => handleOpenEdit(dept)} />)}
                    {canDeleteDepartment && (<DeleteButton onClick={() => triggerDelete(dept.id)} />)}
                </div>
            ),
            align: "left"
        }
    ];

    return (
        <div className="w-full">
            <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden">
                {/* Page Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 px-3.5 sm:px-5 py-3 border-b border-line shrink-0">
                        <div className="w-full sm:w-auto flex items-center justify-between">
                            <h2 className="text-sm min-[992px]:text-base font-bold text-ink flex items-center gap-2">
                                Department Management
                                <span className="px-2 min-[992px]:px-2.5 py-0.5 rounded-full text-[11px] min-[992px]:text-xs font-bold bg-slate-800 text-white shadow-xs dark:bg-slate-800/90 dark:text-slate-200 dark:border dark:border-slate-700/60">
                                    {total || 0}
                                </span>
                            </h2>
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                            <div className="w-full sm:w-64 min-w-0">
                                <SearchInput
                                    value={searchTerm}
                                    onChange={handleSearch}
                                    placeholder="Search departments..."
                                    className="w-full"
                                    fullWidthOnMobileOnly={false}
                                />
                            </div>
                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                {canExportDepartment && (
                                    <ExportCSVButton
                                        fetchData={fetchDepartmentsForExport}
                                        columns={csvColumns}
                                        filename={csvFilename}
                                        text="Export"
                                        width="auto"
                                        className="flex-1 sm:flex-none justify-center whitespace-nowrap"
                                    />
                                )}
                                {canCreateDepartment && (
                                    <CustomButton
                                        text="Add Department"
                                        icon={FaPlus}
                                        onClick={handleOpenAdd}
                                        width="auto"
                                        className="flex-1 sm:flex-none justify-center whitespace-nowrap"
                                    />
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Departments Table */}
                    <div
                        ref={tableRef}
                        tabIndex={0}
                        data-table-nav
                        className="flex-1 min-h-0 flex flex-col"
                    >
                        <DataTable
                            columns={columns}
                            data={sortedDepartments}
                            rowKey={(row) => row.id}
                            loading={loading}
                            emptyMessage="No departments found."
                            rowClassName={(_row, index) =>
                                index === focusedIndex
                                    ? "bg-primary/8"
                                    : ""
                            }
                            onRowClick={(dept, index) => {
                                setFocusedIndex(index);
                                tableRef.current?.focus({ preventScroll: true });
                                handleOpenView(dept);
                            }}
                            onLoadMore={loadMore}
                            loadingMore={loadingMore}
                            hasMore={hasMore}
                            className="border-0 rounded-none shadow-none"
                        />
                    </div>
            </div>

                {/* Add/Edit Modal */}
                <CommonModal
                    show={showFormModal}
                    onHide={handleRequestCloseFormModal}
                    title={
                        <div className="flex flex-col">
                            <div className="flex items-center gap-1.5">
                                <span>{editMode ? "Edit Department" : "Add New Department"}</span>
                                {formData.code && (
                                    <span className="text-purple-400 text-sm leading-none font-mono">*{formData.code}</span>
                                )}
                            </div>
                            {editMode && <RecordAuditInfo auditData={auditInfo} title="Department" />}
                        </div>
                    }
                    overflowVisible={true}
                    footer={
                        <div className="flex items-center justify-end gap-2 w-full flex-wrap sm:flex-nowrap">
                            <CustomButton
                                text="Clear"
                                icon={FaEraser}
                                variant="secondary"
                                width="auto"
                                className="flex-1 sm:flex-none justify-center"
                                onClick={() => {
                                    setFormData({
                                        id: formData.id,
                                        code: formData.code,
                                        name: "",
                                        description: "",
                                    });
                                    setFormErrors({});
                                    setTimeout(() => {
                                        const nameInput = formRef.current?.querySelector<HTMLInputElement>('input[name="name"]');
                                        nameInput?.focus();
                                    }, 50);
                                }}
                            />
                            <CustomButton
                                text={isSubmitting ? (editMode ? "Updating..." : "Saving...") : (editMode ? "Update" : "Save")}
                                icon={FaSave}
                                width="auto"
                                className="flex-1 sm:flex-none justify-center"
                                onClick={submitForm}
                                disabled={loading || isSubmitting || !formData.name.trim()}
                            />
                        </div>
                    }
                >
                    <form ref={formRef} id="departmentForm" onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} className="space-y-4 p-2" noValidate>
                        <div className="grid grid-cols-1 gap-4">
                            <TextInput
                                label="Department Name"
                                name="name"
                                value={formData.name}
                                placeholder="e.g. Information Technology"
                                required
                                onChange={handleChange}
                                error={formErrors.name}
                            />
                            <TextInput
                                label="Description"
                                name="description"
                                value={formData.description}
                                placeholder="Enter department description"
                                onChange={handleChange}
                            />
                        </div>
                    </form>
                </CommonModal>

                {/* View Details Modal */}
                <CommonViewModal
                    show={showViewModal}
                    onHide={handleCloseViewModal}
                    modalTitle="Department Details"
                    avatarText={selectedDept ? selectedDept.name.charAt(0).toUpperCase() : ""}
                    headerTitle={selectedDept ? selectedDept.name : ""}
                    headerSubtitle={selectedDept ? `ID: ${selectedDept.id}` : ""}
                    sections={selectedDept ? [
                        {
                            fields: [
                                { label: "Department Name", value: selectedDept.name },
                                { label: "Description", value: selectedDept.description || "N/A" },
                                { label: "Department ID", value: <span className="text-ink-subtle font-mono text-sm">{String(selectedDept.id)}</span> }
                            ]
                        }
                    ] : []}
                />

                {/* Custom Delete Confirm Modal */}
                <CommonConfirmModal
                    show={showDeleteModal}
                    onHide={() => {
                        setShowDeleteModal(false);
                        setDeptToDelete(null);
                        setTimeout(() => tableRef.current?.focus({ preventScroll: true }), 100);
                    }}
                    onConfirm={handleDeleteConfirm}
                    title="Confirm Delete"
                    message="Are you sure you want to delete this department?"
                    confirmText="Delete"
                    confirmVariant="danger"
                    isDangerous={true}
                />

                {/* Discard Changes Confirm Modal (Esc key / Close when form is modified) */}
                <CommonConfirmModal
                    isOpen={saveConfirmOpen}
                    onClose={handleResume}
                    onCancel={handleDiscard}
                    onConfirm={handleSaveFromModal}
                    title="Discard Changes?"
                    message="Are you sure you want to leave? Any unsaved department details will be lost."
                    warningText="Save to keep your changes, or Discard to leave."
                    cancelText="Discard"
                    cancelVariant="danger"
                    confirmText="Save"
                    confirmVariant="primary"
                    confirmIcon={FaSave}
                    isDangerous={false}
                    defaultFocusCancel={false}
                />
        </div>
    );
};

export default DepartmentList;

