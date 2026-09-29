import React, { useEffect, useState, useMemo } from 'react';
import { getAllAuditLogs } from '../../../services/auditService';
import type { DataTableColumn } from '../../../components/ui/table/DataTable';
import DataTable from '../../../components/ui/table/DataTable';
import SearchInput from '../../../components/ui/SearchInput/SearchInput';
import DatePickerCalendar from '../../../components/ui/DatePickerCalendar/DatePickerCalendar';
import { X } from 'lucide-react';
interface AuditLog {
  id: string;
  entityName: string;
  entityId: string;
  recordName?: string;
  action: string;
  changedByName: string;
  changedAt: string;
}
const AuditLogPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalLogs, setTotalLogs] = useState(0);
  const ITEMS_PER_PAGE = 15;

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchLogs();
  }, [currentPage, debouncedSearch, fromDate, toDate]);

  const fetchLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getAllAuditLogs({
        page: currentPage,
        limit: ITEMS_PER_PAGE,
        search: debouncedSearch || undefined,
        startDate: fromDate || undefined,
        endDate: toDate || undefined,
      });
      setLogs(response.data?.data || []);
      setTotalLogs(response.data?.total || 0);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch audit logs');
    } finally {
      setLoading(false);
    }
  };

  const getActionBadge = (action: string) => {
    const actionStyles: Record<string, string> = {
      CREATE: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/50',
      UPDATE: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/50',
      DELETE: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800/50',
      LOGIN_SUCCESS: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-400 dark:border-sky-800/50',
      LOGIN_FAILED: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-800/50',
    };

    const style = actionStyles[action?.toUpperCase()] || 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/50 dark:text-slate-300 dark:border-slate-700';

    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase shadow-2xs border ${style}`}>
        {action}
      </span>
    );
  };

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  const totalPages = Math.ceil(totalLogs / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;

  const columns: DataTableColumn<AuditLog>[] = useMemo(() => [
    {
      header: "#",
      width: "60px",
      render: (_row, index) => <span className="text-xs text-ink-subtle font-medium">{startIndex + index + 1}</span>,
      align: "center",
    },
    {
      header: "TIME",
      accessor: "changedAt",
      render: (row) => {
        const date = new Date(row.changedAt);
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        let hours = date.getHours();
        const minutes = date.getMinutes().toString().padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12;
        const strHours = hours.toString().padStart(2, '0');
        
        return (
          <span className="text-xs font-medium text-ink-subtle whitespace-nowrap">
            {`${day}-${month}-${year}, ${strHours}:${minutes} ${ampm}`}
          </span>
        );
      },
    },
    {
      header: "ENTITY",
      accessor: "entityName",
      render: (row) => {
        const entityMap: Record<string, string> = {
          PRODUCT: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/40',
          SUPPLIER: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40',
          CUSTOMER: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/40',
          SHIFT: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800/40',
          MACHINE: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/40',
          EMPLOYEE: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/40',
          USER: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800/40',
          ROLE: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/40',
        };
        const entityUpper = (row.entityName || '').toUpperCase();
        const style = entityMap[entityUpper] || 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/50 dark:text-slate-300 dark:border-slate-700';

        return (
          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold tracking-wider uppercase border shadow-2xs ${style}`}>
            {row.entityName}
          </span>
        );
      },
    },
    {
      header: "RECORD ID",
      accessor: "entityId",
      render: (row) => (
        <span
          className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-card-2 px-2 py-0.5 rounded border border-slate-200 dark:border-line-soft truncate block max-w-[130px] shadow-2xs"
          title={row.entityId}
        >
          {row.entityId}
        </span>
      ),
    },
    {
      header: "RECORD NAME",
      accessor: "recordName",
      render: (row) => (
        <span className="text-sm font-semibold text-ink truncate block max-w-[200px]" title={row.recordName || row.entityId}>
          {row.recordName || "-"}
        </span>
      ),
    },
    {
      header: "USER",
      accessor: "changedByName",
      render: (row) => (
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] font-bold uppercase shadow-sm border border-primary/20 shrink-0">
            {row.changedByName && row.changedByName !== "Unknown" ? row.changedByName.charAt(0) : '?'}
          </div>
          <span className="text-sm font-medium text-ink capitalize truncate max-w-[90px]" title={row.changedByName}>
            {row.changedByName}
          </span>
        </div>
      ),
    },
    {
      header: "ACTION",
      accessor: "action",
      render: (row) => getActionBadge(row.action),
    },
  ], [startIndex]);

  return (
    <div>
      <div className="max-w-[1400px] xl:mr-auto bg-card rounded-2xl shadow-sm border border-line overflow-hidden">
        {/* ── HEADER ── */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 p-6 border-b border-line">
          <div>
            <h2 className="text-2xl font-bold text-ink flex items-center gap-2">
              System Audit Logs
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 dark:bg-card-2 dark:text-slate-200 dark:border-line-soft shadow-2xs">
                {totalLogs ?? 0}
              </span>
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 relative w-full md:w-auto">
            <div className="w-36 sm:w-40">
              <DatePickerCalendar
                name="auditFromDate"
                value={fromDate}
                maxDate={toDate || undefined}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="From Date"
              />
            </div>

            <div className="w-36 sm:w-40">
              <DatePickerCalendar
                name="auditToDate"
                value={toDate}
                minDate={fromDate || undefined}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="To Date"
              />
            </div>

            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                  setCurrentPage(1);
                }}
                className="h-10 px-3 rounded-md text-xs font-semibold bg-card-2 hover:bg-line border border-line-soft text-ink-subtle hover:text-ink transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Clear date filter"
              >
                <X size={14} />
                <span>Clear</span>
              </button>
            )}

            <SearchInput
              value={searchTerm}
              onChange={handleSearch}
              placeholder="Search audit logs..."
            />
          </div>
        </div>

        {/* ── CONTENT ── */}
        <div className="p-0 outline-none">
          {error && (
            <div className="p-4 bg-red-500/10 text-red-500 text-sm border-b border-red-500/20">
              {error}
            </div>
          )}
          
          <DataTable
            columns={columns}
            data={logs}
            rowKey={(row) => row.id}
            loading={loading}
            emptyMessage="No audit logs found for the selected entity."
            density="compact"
            pagination={{
              currentPage,
              totalPages,
              onPageChange: setCurrentPage
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default AuditLogPage;
