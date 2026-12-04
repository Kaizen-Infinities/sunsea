import { useState, useEffect, useCallback, useRef } from "react";
import { useSocketSync } from "./useSocketSync";

const PAGE_SIZE = 12;

interface UseInfiniteListOptions<T> {
  /** Called with (page, pageSize) — must return { data: T[], total: number } */
  fetcher: (page: number, pageSize: number) => Promise<{ data: T[]; total: number }>;
  /** String that changes whenever filters/search change — triggers a full reset to page 1 */
  resetKey: string;
  pageSize?: number;
  /** Socket module name for real-time sync (e.g. "salesInvoice") */
  socketModule?: string;
  /** Set false to skip fetching (e.g. waiting for a permission check) */
  enabled?: boolean;
}

interface UseInfiniteListResult<T> {
  items: T[];
  total: number;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  loadMore: () => void;
  refresh: () => void;
}

export function useInfiniteList<T = any>({
  fetcher,
  resetKey,
  pageSize = PAGE_SIZE,
  socketModule,
  enabled = true,
}: UseInfiniteListOptions<T>): UseInfiniteListResult<T> {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // Keep mutable refs so closure callbacks always see the latest values
  const pageRef = useRef(1);
  const loadingRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const fetchPage = useCallback(
    async (pageNum: number, reset: boolean) => {
      if (!enabled) return;
      if (reset || pageNum === 1) {
        setLoading(true);
        loadingRef.current = true;
      } else {
        setLoadingMore(true);
        loadingMoreRef.current = true;
      }

      try {
        const res = await fetcherRef.current(pageNum, pageSize);
        const newItems: T[] = (res as any)?.data ?? (Array.isArray(res) ? res : []);
        const newTotal: number = (res as any)?.total ?? (pageNum === 1 ? newItems.length : total);

        setTotal(newTotal);
        setHasMore(newItems.length >= pageSize);

        if (reset || pageNum === 1) {
          setItems(newItems);
        } else {
          setItems((prev) => [...prev, ...newItems]);
        }

        pageRef.current = pageNum;
        setPage(pageNum);
      } catch {
        // errors handled by callers' toast — we just stop spinning
      } finally {
        setLoading(false);
        setLoadingMore(false);
        loadingRef.current = false;
        loadingMoreRef.current = false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled, pageSize]
  );

  // Reset whenever resetKey or enabled changes
  useEffect(() => {
    if (!enabled) return;
    pageRef.current = 1;
    fetchPage(1, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, enabled]);

  const loadMore = useCallback(() => {
    if (loadingRef.current || loadingMoreRef.current || !hasMore) return;
    fetchPage(pageRef.current + 1, false);
  }, [hasMore, fetchPage]);

  const refresh = useCallback(() => {
    pageRef.current = 1;
    fetchPage(1, true);
  }, [fetchPage]);

  // Real-time socket sync — reset to page 1 on any change.
  // Skip while loadMore is in progress: a concurrent reset sets loading=true,
  // which collapses all rows and forces scrollTop to 0.
  useSocketSync(socketModule as string, undefined, () => {
    if (!socketModule) return;
    if (loadingMoreRef.current) return;
    pageRef.current = 1;
    fetchPage(1, true);
  });

  return { items, total, loading, loadingMore, hasMore, loadMore, refresh };
}
