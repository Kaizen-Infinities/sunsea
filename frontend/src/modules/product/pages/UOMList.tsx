import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { FaSearch } from "react-icons/fa";
import { usePageShortcuts } from "../../../hooks/usePageShortcuts";
import { useInfiniteList } from "../../../hooks/useInfiniteList";
import DataTable, { type DataTableColumn } from "../../../components/ui/table/DataTable";
import { useUOM } from "../../../hooks/useUOM";

const UOMList: React.FC = () => {
    const { units, loading: unitsLoading, error } = useUOM();
    const [searchTerm, setSearchTerm] = useState("");

    usePageShortcuts({});

    const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchTerm(e.target.value);
    };

    // Filter units based on the search term (client-side, since useUOM loads all at once)
    const filteredUnits = useMemo(() => {
        const searchLower = searchTerm.toLowerCase();
        return units.filter(u =>
            (u.code || '').toLowerCase().includes(searchLower) ||
            (u.label || '').toLowerCase().includes(searchLower) ||
            (u.category || '').toLowerCase().includes(searchLower)
        );
    }, [units, searchTerm]);

    // Keep a ref so the fetcher closure always sees the latest filteredUnits
    const filteredUnitsRef = useRef(filteredUnits);
    useEffect(() => { filteredUnitsRef.current = filteredUnits; }, [filteredUnits]);

    const { items: paginatedUOMs, total, loadMore, loadingMore, hasMore, refresh } = useInfiniteList<any>({
        fetcher: useCallback((page: number, pageSize: number) => {
            const all = filteredUnitsRef.current;
            const start = (page - 1) * pageSize;
            const slice = all.slice(start, start + pageSize);
            return Promise.resolve({ data: slice, total: all.length });
        }, []),
        resetKey: searchTerm,
        enabled: !unitsLoading,
    });

    // Re-run when filteredUnits changes (units loaded or search changed)
    useEffect(() => {
        if (!unitsLoading) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filteredUnits, unitsLoading]);

    const columns: DataTableColumn<any>[] = [
        { header: "#", render: (_, index) => index + 1, width: "60px", align: "center" },
        { header: "Category", accessor: "category", render: (uom) => <span style={{ textTransform: 'capitalize' }}>{uom.category}</span> },
        { header: "Code", accessor: "code" },
        { header: "Label / Name", accessor: "label" }
    ];

    return (
        <div className="w-full">
            <div className="w-full bg-card rounded-2xl shadow-sm border border-line overflow-hidden">
                    {/* Page Header */}
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 p-6 border-b border-line shrink-0">
                        <div>
                            <h2 className="text-2xl font-bold text-ink">UOM Management
                                <span className="ml-2 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-white shadow-xs dark:bg-slate-800/90 dark:text-slate-200 dark:border dark:border-slate-700/60">
                                    {total}
                                </span>
                            </h2>
                        </div>
                        <div className="flex items-center gap-3 w-full md:w-auto justify-end">
                            <div className="relative w-full md:w-72">
                                <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
                                <input
                                    type="text"
                                    className="w-full pl-10 pr-4 py-2 bg-card border border-line rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                                    placeholder="Search by code, name, or category..."
                                    value={searchTerm}
                                    onChange={handleSearch}
                                    data-search-input
                                />
                            </div>
                        </div>
                    </div>

                    {/* UOMs Table */}
                    {error ? (
                        <div className="text-center p-5 text-red-500">
                            {error}
                        </div>
                    ) : (
                        <div className="p-0 flex-1 min-h-0 flex flex-col">
                            <DataTable
                                columns={columns}
                                data={paginatedUOMs}
                                rowKey={(row) => `${row.category}-${row.code}`}
                                loading={unitsLoading}
                                emptyMessage="No UOMs found."
                                className="border-0 rounded-none shadow-none"
                                onLoadMore={loadMore}
                                loadingMore={loadingMore}
                                hasMore={hasMore}
                            />
                        </div>
                    )}
            </div>
        </div>
    );
};

export default UOMList;

