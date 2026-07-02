'use client';

/** Hook: load balances and POST refresh-balances for logged-in accounts on current page. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetchWithRetry } from '@/lib/retry-fetch';
import { SUPERCOINS_PAGE_SIZE, type AccountBalance } from './types';

export function useSupercoinsPage() {
  const [rows, setRows] = useState<AccountBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(rows.length / SUPERCOINS_PAGE_SIZE));
  const pageRows = useMemo(
    () => rows.slice(page * SUPERCOINS_PAGE_SIZE, page * SUPERCOINS_PAGE_SIZE + SUPERCOINS_PAGE_SIZE),
    [rows, page],
  );
  const loggedInOnPage = pageRows.filter((r) => r.hasSession);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetchWithRetry<AccountBalance[]>('/api/accounts/balances');
      setRows(data);
      setPage((p) => Math.min(p, Math.max(0, Math.ceil(data.length / SUPERCOINS_PAGE_SIZE) - 1)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load balances');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function refreshBalances(accountIds?: string[]) {
    setRefreshing(true);
    setError(null);
    try {
      const result = await apiFetchWithRetry<{ queued: number; message: string }>(
        '/api/accounts/refresh-balances',
        { method: 'POST', body: JSON.stringify(accountIds?.length ? { accountIds } : {}) },
      );
      alert(result.message);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Refresh failed');
    } finally {
      setRefreshing(false);
    }
  }

  return {
    rows,
    loading,
    refreshing,
    page,
    setPage,
    totalPages,
    pageRows,
    loggedInOnPage,
    error,
    refreshBalances,
  };
}
