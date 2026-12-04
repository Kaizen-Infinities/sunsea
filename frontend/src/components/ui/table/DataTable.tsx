import React, { useRef, useEffect, useLayoutEffect } from "react";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa";
import CommonLoader from "../Loader/CommonLoader";

export interface DataTableColumn<T> {
  header: string;
  /**
   * Optional JSX to render in the column header instead of the plain `header` string.
   * Use this when you need multi-line or styled header content (e.g. "PRESENT / 7d").
   * `header` is still required for ColumnToggle / CSV export.
   */
  headerNode?: React.ReactNode;
  /** Simple key lookup on the row object */
  accessor?: keyof T;
  /** Custom cell renderer — receives the row and its index. Overrides `accessor` if both given. */
  render?: (row: T, index: number) => React.ReactNode;
  /** Optional explicit width (e.g. "50px"). If omitted, common columns
   *  (#, STATUS, ACTIONS, PRIORITY, etc.) get a sensible default width
   *  automatically based on their header text — see AUTO_WIDTH_BY_HEADER.
   *  Anything else stays tight around its own content (no stretching);
   *  leftover space becomes even gaps between columns instead. */
  width?: string;
  /** Optional alignment for this column's header and cells. Defaults to "left" if not set. */
  align?: "left" | "center" | "right";
}

export interface DataTablePagination {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
  pageSize?: number;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  emptyMessage?: React.ReactNode;
  pagination?: DataTablePagination;
  className?: string;
  /** Optional row click handler */
  onRowClick?: (row: T, index: number) => void;
  /** Optional function to render a full-width sub-row underneath a row */
  renderSubRow?: (row: T, index: number) => React.ReactNode;
  /** Optional custom class names for the row */
  rowClassName?: (row: T, index: number) => string;
  /** Optional inline styles for the row */
  getRowStyle?: (row: T, index: number) => React.CSSProperties;
  /** Optional override for the default min-height classes */
  minHeightClassName?: string;
  /** Optional override for the default max-height (scroll cap) classes */
  maxHeightClassName?: string;
  /** Reduce cell/header padding for dense tables */
  density?: "default" | "compact";
  /** Optional outer border and rounded corners. Defaults to false so table sits flush within parent cards without double borders or corner cuts */
  bordered?: boolean;
  /** When provided, fires with the number of full rows that fit in the visible scroll area. Use this to drive dynamic page sizes so the table fills the viewport without an internal scrollbar. */
  onAutoPageSize?: (rows: number) => void;
  /** Infinite scroll: called when the user scrolls near the bottom and more data is available */
  onLoadMore?: () => void;
  /** True while the next page is being fetched (shows a spinner at the bottom) */
  loadingMore?: boolean;
  /** Whether more data exists beyond what is currently shown */
  hasMore?: boolean;
}

const alignClass: Record<NonNullable<DataTableColumn<any>["align"]>, string> = {
  left: "text-left justify-start",
  center: "text-center justify-center",
  right: "text-right justify-end",
};

const TABLE_MIN_HEIGHT_CLASS = "min-h-[300px]";
const TABLE_MAX_HEIGHT_CLASS = "max-h-[540px]";

function DataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  emptyMessage = "No records found.",
  pagination,
  className = "",
  onRowClick,
  renderSubRow,
  rowClassName,
  getRowStyle,
  minHeightClassName = TABLE_MIN_HEIGHT_CLASS,
  maxHeightClassName = TABLE_MAX_HEIGHT_CLASS,
  density = "compact",
  bordered = false,
  onAutoPageSize,
  onLoadMore,
  loadingMore = false,
  hasMore = false,
}: DataTableProps<T>) {
  const cellPaddingClass = density === "compact"
    ? "px-2 py-1 sm:px-3 sm:py-1.5"
    : "px-3 py-1.5 sm:px-4 sm:py-2";

  const headerPaddingClass = density === "compact"
    ? "px-2 py-1.5 sm:px-3 sm:py-2"
    : "px-3 py-2 sm:px-4 sm:py-2.5";

  const rowMinHeightClass = density === "compact" ? "min-h-[36px]" : "min-h-[48px]";

  const gridTemplateColumns = columns.map((col) => col.width ?? "minmax(max-content, 1fr)").join(" ");

  const showingPlaceholder = loading || data.length === 0;

  const hasPager = Boolean(
    pagination && (
      pagination.totalPages > 1 ||
      Boolean(pagination.onPageSizeChange)
    )
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const savedScrollTopRef = useRef(0);

  // When loadMore starts, save scrollTop; when it finishes, restore it.
  // This guards against anything (e.g. socket sync race) that resets the DOM
  // scroll position while new items are being appended.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (loadingMore) {
      savedScrollTopRef.current = el.scrollTop;
    } else if (savedScrollTopRef.current > 0) {
      el.scrollTop = savedScrollTopRef.current;
      savedScrollTopRef.current = 0;
    }
  }, [loadingMore]);

  // Auto page size (for pages that still use it)
  useEffect(() => {
    if (!onAutoPageSize) return;
    const el = scrollRef.current;
    if (!el) return;
    const rowH = density === "compact" ? 36 : 48;
    const compute = () => {
      const rows = Math.max(5, Math.floor(el.clientHeight / rowH));
      onAutoPageSize(rows);
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onAutoPageSize, density]);

  // Infinite scroll sentinel observer.
  // `loading` is included so the observer recreates (and re-fires) after the
  // initial page-1 fetch finishes — the first fire is blocked by loadingRef
  // while page 1 is in-flight, so without this dep the sentinel never retriggers.
  useEffect(() => {
    if (!onLoadMore) return;
    const sentinel = sentinelRef.current;
    const scrollEl = scrollRef.current;
    if (!sentinel || !scrollEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore) {
          onLoadMore();
        }
      },
      { root: scrollEl, threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [onLoadMore, hasMore, loadingMore, loading]);

  const outerGridStyle: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns,
    width: "100%",
    minWidth: "100%",
  };

  const rowStyle: React.CSSProperties = {
    display: "grid",
    gridColumn: "1 / -1",
    gridTemplateColumns: "subgrid",
  };

  const fullSpanStyle: React.CSSProperties = { gridColumn: "1 / -1" };

  return (
    <div className={`w-full overflow-hidden ${bordered ? "border border-line-soft rounded-xl" : ""} ${className}`}>
      <div className={`flex flex-col overflow-hidden ${minHeightClassName} ${maxHeightClassName}`}>
        <div
          ref={scrollRef}
          className="flex-1 min-h-0 w-full overflow-auto overscroll-contain flex flex-col"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          <div role="table" className="w-full text-sm" style={outerGridStyle}>
            {/* Sticky header */}
            <div role="row" style={rowStyle}>
              {columns.map((col, i) => (
                <div
                  key={i}
                  role="columnheader"
                  className={`sticky top-0 z-10 bg-head flex items-center ${headerPaddingClass} font-bold text-[9.5px] min-[992px]:text-[11px] tracking-[1.2px] min-[992px]:tracking-[1.5px] uppercase text-ink-muted whitespace-nowrap border-b border-line-soft ${alignClass[col.align ?? "left"]}`}
                >
                  {col.headerNode ?? col.header}
                </div>
              ))}
            </div>

            {/* Body rows */}
            {!showingPlaceholder &&
              data.map((row, index) => {
                const subRow = renderSubRow ? renderSubRow(row, index) : null;
                const extraClassName = rowClassName ? rowClassName(row, index) : "";
                const extraStyle = getRowStyle ? getRowStyle(row, index) : {};
                return (
                  <React.Fragment key={rowKey(row)}>
                    <div
                      role="row"
                      style={{ ...rowStyle, ...extraStyle }}
                      className={`${rowMinHeightClass} border-b border-line-soft/50 hover:bg-card-2/70 transition-all duration-200 ${onRowClick ? "cursor-pointer" : ""} ${extraClassName}`}
                      onClick={() => onRowClick && onRowClick(row, index)}
                    >
                      {columns.map((col, ci) => (
                        <div
                          key={ci}
                          role="cell"
                          className={`flex items-center ${cellPaddingClass} text-ink text-[12px] min-[992px]:text-[13px] font-medium min-w-0 ${alignClass[col.align ?? "left"]}`}
                        >
                          {col.render
                            ? col.render(row, index)
                            : col.accessor
                              ? <span className="block truncate" title={String(row[col.accessor] ?? "")}>{String(row[col.accessor] ?? "")}</span>
                              : null}
                        </div>
                      ))}
                    </div>
                    {subRow && (
                      <div role="row" style={rowStyle}>
                        <div style={fullSpanStyle} onClick={(e) => e.stopPropagation()}>
                          {subRow}
                        </div>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
          </div>

          {/* Empty / loading placeholder */}
          {showingPlaceholder && (
            <div className="flex-1 flex items-center justify-center min-w-full px-6 py-8 text-center text-base sm:text-lg text-ink-subtle">
              {loading ? (
                <CommonLoader text="Loading data..." fullScreen={false} />
              ) : (
                emptyMessage
              )}
            </div>
          )}

          {/* Infinite scroll sentinel + load-more spinner */}
          {onLoadMore && !showingPlaceholder && (
            <>
              <div ref={sentinelRef} className="h-1 w-full shrink-0" />
              {loadingMore && (
                <div className="flex justify-center items-center py-3 min-w-full shrink-0">
                  <CommonLoader text="Loading more..." fullScreen={false} />
                </div>
              )}
            </>
          )}
        </div>

        {/* Legacy paginator (kept for pages that still use it) */}
        {hasPager && pagination && (
          <div className="shrink-0 relative flex items-center justify-center px-4 py-3 sm:py-3.5 border-t border-line-soft bg-head/50">
            {pagination.onPageSizeChange && (
              <div className="hidden sm:flex absolute right-4 items-center gap-1.5 text-xs text-ink-muted">
                <span>Rows:</span>
                <select
                  value={pagination.pageSize || 25}
                  onChange={(e) => pagination.onPageSizeChange!(Number(e.target.value))}
                  className="bg-card border border-line-soft text-ink rounded-lg px-2 py-1 text-xs font-semibold focus:outline-none focus:border-accent"
                >
                  {(pagination.pageSizeOptions || [10, 25, 50, 100]).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={pagination.currentPage <= 1}
                onClick={() => pagination.onPageChange(pagination.currentPage - 1)}
                className="flex items-center justify-center h-8 w-8 rounded-lg border border-line-soft
                              text-ink-subtle hover:text-accent hover:border-accent/30 hover:bg-accent/10
                              disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent
                              transition-all duration-200"
              >
                <FaChevronLeft size={11} />
              </button>
              <div className="text-xs sm:text-sm text-ink-muted font-semibold px-1">
                Page <span className="text-ink">{pagination.currentPage}</span> of <span className="text-ink">{pagination.totalPages || 1}</span>
              </div>
              <button
                type="button"
                disabled={pagination.currentPage >= pagination.totalPages}
                onClick={() => pagination.onPageChange(pagination.currentPage + 1)}
                className="flex items-center justify-center h-8 w-8 rounded-lg border border-line-soft
                              text-ink-subtle hover:text-accent hover:border-accent/30 hover:bg-accent/10
                              disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent
                              transition-all duration-200"
              >
                <FaChevronRight size={11} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default DataTable;
