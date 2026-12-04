import React, { useState, useCallback, useEffect, useRef } from "react";
import { usePageShortcuts } from "../../../hooks/usePageShortcuts";
import { useTableKeyboardNav } from "../../../hooks/useTableKeyboardNav";
import { FaPlus } from "react-icons/fa";
import { useNavigate } from "react-router-dom";

import { useInfiniteList } from "../../../hooks/useInfiniteList";
import { goodsDispatchService } from "../../../services/goodsDispatchService";

import CustomButton from "../../../components/ui/Button/Button";
import DataTable from "../../../components/ui/table/DataTable";
import type { DataTableColumn } from "../../../components/ui/table/DataTable";
import SearchInput from "../../../components/ui/SearchInput/SearchInput";
import StatusBadge from "../../../components/ui/StatusBadge/Badge";
import ViewButton from "../../../components/ui/viewbutton/ViewButton";
import EditButton from "../../../components/ui/EditButton/EditButton";
import FilterPopover from "../../../components/ui/FilterPopover/FilterPopover";
import DatePickerCalendar from "../../../components/ui/DatePickerCalendar/DatePickerCalendar";
import SelectInput from "../../../components/form/SelectInput/SelectInput";
import { formatDate } from "../../../utils/dateUtils";
import { usePermission } from "../../../hooks/usePermission";

const GoodsDispatchList: React.FC = () => {
  const navigate = useNavigate();
  const { can } = usePermission();

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [filterStatus, setFilterStatus] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const [draftFilterStatus, setDraftFilterStatus] = useState("");
  const [draftFilterDateFrom, setDraftFilterDateFrom] = useState("");
  const [draftFilterDateTo, setDraftFilterDateTo] = useState("");

  const hasActiveFilters = !!(filterStatus || filterDateFrom || filterDateTo);
  const activeFilterCount = [filterStatus, filterDateFrom, filterDateTo].filter(Boolean).length;

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const { items: displayDispatches, loading, loadingMore, hasMore, loadMore, refresh } = useInfiniteList({
    fetcher: useCallback((page: number, pageSize: number) =>
      goodsDispatchService.fetchAll({
        page,
        limit: pageSize,
        search: debouncedSearch || undefined,
        status: filterStatus || undefined,
        dateFrom: filterDateFrom || undefined,
        dateTo: filterDateTo || undefined,
      }).then((res: any) => ({
        data: Array.isArray(res) ? res : (res.data || res.dispatches || []),
        total: typeof res === "object" && !Array.isArray(res) ? (res.total ?? res.meta?.total ?? 0) : 0,
      })),
    [debouncedSearch, filterStatus, filterDateFrom, filterDateTo]),
    resetKey: `${debouncedSearch}:${filterStatus}:${filterDateFrom}:${filterDateTo}`,
    socketModule: "goodsDispatch",
  });

  usePageShortcuts({
    onRefresh: () => refresh(),
    onNew: () => can("goods-dispatch.create") && navigate("/production/goods-dispatch/create"),
  });

  const handleApplyFilters = () => {
    setFilterStatus(draftFilterStatus);
    setFilterDateFrom(draftFilterDateFrom);
    setFilterDateTo(draftFilterDateTo);
  };

  const handleClearFilters = () => {
    setDraftFilterStatus("");
    setDraftFilterDateFrom("");
    setDraftFilterDateTo("");
    setFilterStatus("");
    setFilterDateFrom("");
    setFilterDateTo("");
  };

  const handleOpenFilter = () => {
    setDraftFilterStatus(filterStatus);
    setDraftFilterDateFrom(filterDateFrom);
    setDraftFilterDateTo(filterDateTo);
  };

  const tableRef = useRef<HTMLDivElement>(null);

  const { focusedIndex, setFocusedIndex } = useTableKeyboardNav({
    count: displayDispatches.length,
    onEnter: (i) => { const item = displayDispatches[i]; if (item) navigate(`/production/goods-dispatch/view/${item.id}`); },
    onEdit: (i) => {
      const item = displayDispatches[i];
      const isDirect = item?.items?.length > 0 && item.items.every((it: any) => it.bypassGate);
      if (item && !isDirect && (item.status === "PENDING_GATE_APPROVAL" || item.status === "PENDING_STORE_RECEIPT")) {
        navigate(`/production/goods-dispatch/edit/${item.id}`);
      }
    },
    containerRef: tableRef,
  });

  const columns: DataTableColumn<any>[] = [
    {
      header: "DC No",
      width: "120px",
      accessor: "dcNumber",
      render: (item: any) => <span className="font-semibold text-ink font-mono">{item.dcNumber || "N/A"}</span>,
    },
    {
      header: "Date",
      width: "110px",
      accessor: "dispatchDate",
      render: (item: any) => <span className="text-ink font-semibold">{formatDate(item.dispatchDate)}</span>,
    },
    {
      header: "Vehicle",
      width: "minmax(100px, 1fr)",
      accessor: "vehicleNumber",
      render: (item: any) => <span className="text-ink font-semibold">{item.vehicleNumber}</span>,
    },
    {
      header: "Driver",
      width: "minmax(100px, 1fr)",
      accessor: "driverName",
      render: (item: any) => <span className="text-ink font-semibold">{item.driverName}</span>,
    },
    {
      header: "Items",
      width: "80px",
      accessor: "items",
      render: (item: any) => (
        <span className="text-ink-subtle font-bold">{item.items?.length || 0} PO(s)</span>
      ),
    },
    {
      header: "Status",
      width: "185px",
      accessor: "status",
      render: (item: any) => <StatusBadge status={item.status} />,
    },
    {
      header: "Action",
      width: "90px",
      accessor: "id",
      render: (item: any) => {
        const isDirect = item.items?.length > 0 && item.items.every((it: any) => it.bypassGate);
        return (
          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            {can("goods-dispatch.view") && (
              <ViewButton onClick={() => navigate(`/production/goods-dispatch/view/${item.id}`)} />
            )}
            {!isDirect && (item.status === "PENDING_GATE_APPROVAL" || item.status === "PENDING_STORE_RECEIPT") && can("goods-dispatch.edit") && (
              <EditButton onClick={() => navigate(`/production/goods-dispatch/edit/${item.id}`)} />
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="w-full">
      <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-3 border-b border-line shrink-0">
          <div>
            <h2 className="text-2xl font-bold text-ink">Goods Dispatch</h2>
            <p className="text-sm text-ink-subtle mt-0.5">Manage finished goods dispatches to warehouse</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by DC No, Vehicle, Driver..."
            />
            <FilterPopover
              activeFilterCount={activeFilterCount}
              hasActiveFilters={hasActiveFilters}
              onApply={handleApplyFilters}
              onClear={handleClearFilters}
              onOpen={handleOpenFilter}
            >
              <div className="mb-3">
                <SelectInput
                  label="Status"
                  value={draftFilterStatus}
                  onChange={(e) => setDraftFilterStatus(e.target.value)}
                  defaultOptionLabel="All Statuses"
                  options={[
                    { label: "Pending Gate Approval", value: "PENDING_GATE_APPROVAL" },
                    { label: "Pending Store Receipt", value: "PENDING_STORE_RECEIPT" },
                    { label: "Warehouse Received", value: "WAREHOUSE_RECEIVED" },
                    { label: "Gate Rejected", value: "GATE_REJECTED" },
                    { label: "Store Rejected", value: "STORE_REJECTED" },
                  ]}
                />
              </div>
              <div className="mb-3">
                <label className="block mb-1 text-[11px] uppercase tracking-wider text-ink-subtle font-bold">Date From</label>
                <DatePickerCalendar
                  name="dateFrom"
                  value={draftFilterDateFrom}
                  onChange={(e) => setDraftFilterDateFrom(e.target.value)}
                  placeholder="Select date"
                />
              </div>
              <div className="mb-4">
                <label className="block mb-1 text-[11px] uppercase tracking-wider text-ink-subtle font-bold">Date To</label>
                <DatePickerCalendar
                  name="dateTo"
                  value={draftFilterDateTo}
                  onChange={(e) => setDraftFilterDateTo(e.target.value)}
                  placeholder="Select date"
                />
              </div>
            </FilterPopover>

            {can("goods-dispatch.create") && (
              <CustomButton
                text="Create Dispatch"
                icon={FaPlus}
                onClick={() => navigate("/production/goods-dispatch/create")}
              />
            )}
          </div>
        </div>

        <div ref={tableRef} tabIndex={0} data-table-nav className="outline-none flex-1 min-h-0 flex flex-col">
          <DataTable
            columns={columns}
            data={displayDispatches}
            loading={loading}
            rowKey={(item) => item.id.toString()}
            rowClassName={(_, i) => i === focusedIndex ? "bg-primary/8" : ""}
            onRowClick={(item, i) => { setFocusedIndex(i); navigate(`/production/goods-dispatch/view/${item.id}`); }}
            emptyMessage="No dispatches found"
            onLoadMore={loadMore}
            loadingMore={loadingMore}
            hasMore={hasMore}
            className="border-0 rounded-none shadow-none"
          />
        </div>
      </div>
    </div>
  );
};

export default GoodsDispatchList;

