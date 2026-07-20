'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { apiFetch, downloadExport } from '@/lib/api';
import { getSocketUrl } from '@/lib/api-base';

const RETURN_STATUSES = ['None', 'ReturnRequested', 'InTransit', 'Returned', 'Rejected'] as const;
const REFUND_STATUSES = ['None', 'Pending', 'Processed', 'Failed'] as const;
const SYNC_PERIODS = [
  { value: '7d', label: 'Past 1 week' },
  { value: '30d', label: 'Past 1 month' },
  { value: '90d', label: 'Past 3 months' },
  { value: 'all', label: 'All orders' },
] as const;
const PAGE_SIZE = 50;

interface TrackingEntry {
  id: string;
  flipkartOrderId: string;
  deliveryStatus?: string | null;
  pinCode?: string | null;
  gstNumber?: string | null;
  deliveryOtp?: string | null;
  trackingId?: string | null;
  orderItemName?: string | null;
  quantity?: number | null;
  amount?: number | string | null;
  paymentMode?: string | null;
  source: string;
  returnStatus?: string;
  refundStatus?: string;
  returnNotes?: string;
  account?: { email: string };
}

interface TrackingPage {
  items: TrackingEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface AccountOption {
  id: string;
  email: string;
}

interface TrackingSyncRun {
  id: string;
  accountId: string;
  period: string;
  status: 'Queued' | 'LoggingIn' | 'Running' | 'Success' | 'Failed' | 'Cancelled';
  ordersScraped: number;
  currentOrderId?: string;
  message?: string;
  errorMessage?: string;
  otpSessionId?: string;
  createdAt: string;
  account?: { email: string };
}

const SYNC_STATUS_BADGE: Record<string, string> = {
  Queued: 'bg-slate-500 text-white animate-pulse',
  LoggingIn: 'bg-[var(--accent)] text-white animate-pulse',
  Running: 'bg-indigo-600 text-white animate-pulse',
  Success: 'bg-[var(--success)] text-white',
  Failed: 'bg-[var(--danger)] text-white',
  Cancelled: 'bg-slate-200 text-slate-700',
};

const SYNC_STATUS_HINT: Record<string, string> = {
  Queued: 'Waiting to start…',
  LoggingIn: 'Login / OTP — Instamail auto-fetch or paste OTP below',
  Running: 'Scraping orders…',
  Success: 'Sync complete',
  Failed: 'Check error — click Run to retry',
  Cancelled: 'Stopped',
};

const FINISHED_SYNC_STATUSES: TrackingSyncRun['status'][] = ['Success', 'Failed', 'Cancelled'];

interface PendingOtpSession {
  id: string;
  accountEmail: string;
  expiresAt: string;
}

function shortError(message?: string | null): string {
  if (!message) return SYNC_STATUS_HINT.Failed;
  const firstLine = message.split('\n')[0]?.trim() ?? message;
  return firstLine.length > 160 ? `${firstLine.slice(0, 160)}…` : firstLine;
}

function formatAmount(amount: number | string | null | undefined): string {
  if (amount == null || amount === '') return '—';
  const n = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(n)) return '—';
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function deliveryStatusClass(status?: string | null): string {
  if (!status || status === 'Unknown') return 'bg-slate-200 text-slate-700';
  if (/cancelled/i.test(status)) return 'bg-red-100 text-red-800';
  if (/delivered/i.test(status)) return 'bg-emerald-100 text-emerald-800';
  if (/cancel|fail|return/i.test(status)) return 'bg-red-100 text-red-800';
  if (/out\s*for|arriv|ship|pack|expected|delivery/i.test(status)) return 'bg-sky-100 text-sky-800';
  return 'bg-amber-100 text-amber-900';
}

function TrackingOtpRow({ syncRunId, onSubmitted }: { syncRunId: string; onSubmitted: () => void }) {
  const [session, setSession] = useState<PendingOtpSession | null>(null);
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const poll = () => {
      apiFetch<{ session: PendingOtpSession | null }>(`/api/tracking/sync/${syncRunId}/otp/pending`)
        .then((d) => setSession(d.session))
        .catch(() => setSession(null));
    };
    poll();
    const interval = setInterval(poll, 1000);
    return () => clearInterval(interval);
  }, [syncRunId]);

  if (!session) return null;

  async function submit() {
    if (otp.length !== 6) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/tracking/sync/${syncRunId}/otp/manual`, {
        method: 'POST',
        body: JSON.stringify({ sessionId: session!.id, otp }),
      });
      setOtp('');
      onSubmitted();
    } catch (err) {
      alert('OTP submit failed: ' + (err instanceof Error ? err.message : 'Unknown'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-2 rounded-lg border border-amber-400/70 bg-amber-50 p-2.5 space-y-1.5">
      <p className="text-xs text-amber-900 font-medium">
        OTP for {session.accountEmail} — Instamail auto-fill running, or paste here / type in Chrome
      </p>
      <div className="flex items-center gap-2">
        <input
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="6-digit OTP"
          className="w-32 border rounded-md px-2 py-1 text-sm font-mono"
          autoFocus
        />
        <button
          type="button"
          disabled={otp.length !== 6 || submitting}
          onClick={submit}
          className="px-3 py-1 text-xs rounded-md bg-amber-600 text-white hover:bg-amber-500 disabled:opacity-40"
        >
          {submitting ? '…' : 'Submit OTP'}
        </button>
      </div>
    </div>
  );
}

const ACTIVE_SYNC_STATUSES: TrackingSyncRun['status'][] = ['Queued', 'LoggingIn', 'Running'];
const STOPPABLE_SYNC_STATUSES: TrackingSyncRun['status'][] = ['Queued', 'LoggingIn', 'Running'];

function formatTrackingId(e: TrackingEntry): string {
  const cancelled = !!e.deliveryStatus && /cancelled/i.test(e.deliveryStatus);
  if (cancelled) {
    return e.trackingId?.trim() ? e.trackingId : 'Not applicable (Cancelled)';
  }
  return e.trackingId?.trim() ? e.trackingId : '—';
}

function TrackingSyncPanel({ onSynced }: { onSynced: () => void | Promise<void> }) {
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountId, setAccountId] = useState('');
  const [period, setPeriod] = useState<string>('90d');
  const [runs, setRuns] = useState<TrackingSyncRun[]>([]);
  const [starting, setStarting] = useState(false);
  const [stoppingAll, setStoppingAll] = useState(false);
  const [stoppingIds, setStoppingIds] = useState<Set<string>>(new Set());
  const [removingIds, setRemovingIds] = useState<Set<string>>(new Set());
  const [clearingFinished, setClearingFinished] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshingTable, setRefreshingTable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redisOk, setRedisOk] = useState<boolean | null>(null);

  useEffect(() => {
    fetch(`${getSocketUrl()}/health`)
      .then((r) => r.json())
      .then((h: { redis?: boolean }) => setRedisOk(h.redis ?? null))
      .catch(() => setRedisOk(null));
  }, []);

  useEffect(() => {
    apiFetch<AccountOption[]>('/api/accounts').then(setAccounts).catch(() => {});
  }, []);

  const loadRuns = useCallback(async () => {
    try {
      const data = await apiFetch<TrackingSyncRun[]>('/api/tracking/sync');
      setRuns(data);
    } catch {
      /* keep last known state */
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      await loadRuns();
      await onSynced();
    } finally {
      setRefreshing(false);
    }
  }, [loadRuns, onSynced]);

  async function refreshTableBelow() {
    setRefreshingTable(true);
    setError(null);
    try {
      await onSynced();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to refresh table');
    } finally {
      setRefreshingTable(false);
    }
  }

  useEffect(() => {
    void loadRuns();
    const interval = setInterval(loadRuns, 3000);
    return () => clearInterval(interval);
  }, [loadRuns]);

  useEffect(() => {
    const socket = io(getSocketUrl());
    socket.on('tracking-sync:status', (payload?: { status?: string }) => {
      void loadRuns();
      if (payload?.status === 'Success') onSynced();
    });
    return () => {
      socket.disconnect();
    };
  }, [loadRuns, onSynced]);

  const hasActiveRun = runs.some((r) => ACTIVE_SYNC_STATUSES.includes(r.status));
  const finishedRuns = useMemo(() => runs.filter((r) => FINISHED_SYNC_STATUSES.includes(r.status)), [runs]);

  async function startSync() {
    if (!accountId) {
      setError('Select an account first');
      return;
    }
    setError(null);
    setStarting(true);
    try {
      await apiFetch('/api/tracking/sync', {
        method: 'POST',
        body: JSON.stringify({ accountId, period }),
      });
      await loadRuns();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start sync');
    } finally {
      setStarting(false);
    }
  }

  async function stopRun(id: string) {
    setError(null);
    setStoppingIds((prev) => new Set(prev).add(id));
    setRuns((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, status: 'Cancelled' as const, errorMessage: 'Stopped by user', message: 'Stopping…' } : r,
      ),
    );
    try {
      const updated = await apiFetch<TrackingSyncRun>(`/api/tracking/sync/${id}/cancel`, { method: 'POST' });
      if (updated && typeof updated === 'object' && 'id' in updated) {
        setRuns((prev) => prev.map((r) => (r.id === id ? { ...r, ...updated, status: 'Cancelled' } : r)));
      }
      await loadRuns();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to stop run');
      await loadRuns();
    } finally {
      setStoppingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function stopAll() {
    setError(null);
    setStoppingAll(true);
    setRuns((prev) =>
      prev.map((r) =>
        STOPPABLE_SYNC_STATUSES.includes(r.status as (typeof STOPPABLE_SYNC_STATUSES)[number])
          ? { ...r, status: 'Cancelled' as const, errorMessage: 'Stopped by user', message: 'Stopping…' }
          : r,
      ),
    );
    try {
      await apiFetch('/api/tracking/sync/cancel-all', { method: 'POST' });
      await loadRuns();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to stop all runs');
      await loadRuns();
    } finally {
      setStoppingAll(false);
      setStoppingIds(new Set());
    }
  }

  async function removeRun(id: string) {
    setError(null);
    setRemovingIds((prev) => new Set(prev).add(id));
    setRuns((prev) => prev.filter((r) => r.id !== id));
    try {
      await apiFetch(`/api/tracking/sync/${id}`, { method: 'DELETE' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove run');
      await loadRuns();
    } finally {
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function clearFinished() {
    if (!finishedRuns.length) return;
    setClearingFinished(true);
    setError(null);
    const ids = finishedRuns.map((r) => r.id);
    setRuns((prev) => prev.filter((r) => !ids.includes(r.id)));
    try {
      await Promise.all(ids.map((id) => apiFetch(`/api/tracking/sync/${id}`, { method: 'DELETE' })));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to clear finished runs');
      await loadRuns();
    } finally {
      setClearingFinished(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--text)]">Sync Orders from Flipkart</h3>
          <p className="text-xs text-[var(--muted)] mt-1 max-w-2xl leading-relaxed">
            Pick an account and period, then Run. Chrome opens Flipkart, handles login/OTP, and scrapes order details into
            the table below. Login / fail results stack in the scrollable list — remove any with ×.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={refreshing}
            className="text-xs px-3 py-1.5 rounded-lg border border-[var(--border)] bg-white/60 hover:bg-white disabled:opacity-60"
            title="Refresh sync status and table"
          >
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <button
            type="button"
            disabled={clearingFinished || finishedRuns.length === 0}
            onClick={() => void clearFinished()}
            className="text-xs px-3 py-1.5 rounded-lg border border-[var(--border)] bg-white/60 hover:bg-white disabled:opacity-40"
            title="Permanently remove finished sync cards"
          >
            {clearingFinished ? 'Clearing…' : 'Clear finished'}
          </button>
          <button
            type="button"
            disabled={
              stoppingAll ||
              (!hasActiveRun &&
                !runs.some((r) => STOPPABLE_SYNC_STATUSES.includes(r.status as (typeof STOPPABLE_SYNC_STATUSES)[number])))
            }
            onClick={() => void stopAll()}
            className="text-xs px-3 py-1.5 rounded-lg border border-red-300 text-red-700 bg-red-50/80 hover:bg-red-50 disabled:opacity-40"
            title="Stop every running / queued sync and close Chrome"
          >
            {stoppingAll ? 'Stopping…' : 'Stop All'}
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
      )}
      {redisOk === false && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Redis queue is off — sync runs directly in the API (Chrome should still open). Start Memurai for queue mode.
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-xl bg-white/50 border border-[var(--border)]/60 p-3">
        <label className="space-y-1">
          <span className="block text-xs font-medium text-[var(--muted)]">Account</span>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="border rounded-lg px-3 py-2 text-sm min-w-[240px]"
          >
            <option value="">Select account</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.email}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-xs font-medium text-[var(--muted)]">Period</span>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="border rounded-lg px-3 py-2 text-sm"
          >
            {SYNC_PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          disabled={starting || hasActiveRun || stoppingAll || !accountId}
          onClick={() => void startSync()}
          className="px-5 py-2 text-sm font-medium rounded-lg bg-[var(--accent)] hover:opacity-90 text-white disabled:opacity-50 shadow-sm"
          title={hasActiveRun ? 'Wait for the current sync to finish (or Stop it first)' : undefined}
        >
          {starting ? 'Starting…' : 'Run'}
        </button>
      </div>

      {runs.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--muted)]">
              Sync activity ({runs.length}) — scroll for more
            </p>
          </div>
          <div className="max-h-72 overflow-y-auto space-y-2 pr-1 scroll-smooth rounded-xl border border-[var(--border)]/50 bg-white/40 p-2">
            {runs.map((r) => (
              <div
                key={r.id}
                className="relative rounded-xl border border-[var(--border)] bg-white/90 p-3 text-sm shadow-sm"
              >
                <button
                  type="button"
                  disabled={removingIds.has(r.id)}
                  onClick={() => void removeRun(r.id)}
                  className="absolute top-2 right-2 h-6 w-6 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 text-base leading-none"
                  title="Permanently remove this sync card"
                  aria-label="Remove sync run"
                >
                  ×
                </button>
                <div className="flex items-center justify-between gap-2 pr-7">
                  <span className="font-medium text-[var(--text)] truncate">{r.account?.email ?? r.accountId}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${SYNC_STATUS_BADGE[r.status] ?? 'bg-slate-400 text-white'}`}
                    >
                      {r.status}
                    </span>
                    {STOPPABLE_SYNC_STATUSES.includes(r.status) && (
                      <button
                        type="button"
                        disabled={stoppingIds.has(r.id) || stoppingAll}
                        onClick={() => void stopRun(r.id)}
                        className="text-xs px-2 py-0.5 rounded-md border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-40"
                      >
                        {stoppingIds.has(r.id) ? 'Stopping…' : 'Stop'}
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-[var(--muted)] mt-1.5 leading-relaxed break-words">
                  {r.status === 'Success'
                    ? `Done — ${r.ordersScraped} order(s) synced`
                    : r.status === 'Cancelled'
                      ? r.errorMessage === 'Timed out in queue — click Run again'
                        ? r.errorMessage
                        : 'Stopped by user'
                      : r.status === 'Failed'
                        ? shortError(r.errorMessage)
                        : (SYNC_STATUS_HINT[r.status] ?? r.message ?? 'Working…')}
                </p>
                {r.ordersScraped > 0 && r.status !== 'Success' && (
                  <p className="text-[11px] text-[var(--muted)] mt-0.5">{r.ordersScraped} order(s) scraped so far</p>
                )}
                {r.status === 'LoggingIn' && <TrackingOtpRow syncRunId={r.id} onSubmitted={() => void loadRuns()} />}
                {r.status === 'Success' && (
                  <button
                    type="button"
                    disabled={refreshingTable}
                    onClick={() => void refreshTableBelow()}
                    className="mt-2 text-xs font-medium text-[var(--accent)] hover:underline disabled:opacity-50"
                  >
                    {refreshingTable ? 'Refreshing table…' : 'Refresh table below'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function TrackingPage() {
  const [tab, setTab] = useState<'recent' | 'fast' | 'merged'>('merged');
  const [entries, setEntries] = useState<TrackingEntry[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [refreshNonce, setRefreshNonce] = useState(0);

  const reload = useCallback(
    async (nextPage = 1) => {
      setLoading(true);
      try {
        const path =
          tab === 'recent' ? '/api/tracking/recent' : tab === 'fast' ? '/api/tracking/fast' : '/api/tracking/merged';
        // cache-bust so a post-sync refresh never reuses a stale response
        const data = await apiFetch<TrackingPage>(
          `${path}?page=${nextPage}&pageSize=${PAGE_SIZE}&_=${Date.now()}`,
        );
        setEntries(data.items ?? []);
        setTotal(data.total ?? 0);
        setTotalPages(data.totalPages ?? 1);
        setPage(data.page ?? nextPage);
      } catch {
        setEntries([]);
        setTotal(0);
        setTotalPages(1);
      } finally {
        setLoading(false);
      }
    },
    [tab],
  );

  const handleSynced = useCallback(async () => {
    setPage(1);
    // Bump nonce so the effect always refetches even when already on page 1
    setRefreshNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    setPage(1);
  }, [tab]);

  useEffect(() => {
    void reload(page);
  }, [tab, page, refreshNonce, reload]);

  async function addFastTrack() {
    if (!orderId) return;
    await apiFetch('/api/tracking/fast', { method: 'POST', body: JSON.stringify({ flipkartOrderId: orderId }) });
    setOrderId('');
    setTab('merged');
    setPage(1);
    setRefreshNonce((n) => n + 1);
  }

  async function updateReturnRefund(
    id: string,
    patch: Partial<Pick<TrackingEntry, 'returnStatus' | 'refundStatus' | 'returnNotes'>>,
  ) {
    await apiFetch(`/api/tracking/${id}/return-refund`, { method: 'PATCH', body: JSON.stringify(patch) });
    void reload(page);
  }

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Tracking</h2>
          <p className="text-[var(--muted)] text-sm mt-1">
            Sync Flipkart orders, track delivery status, and manage return / refund notes
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadExport('/api/tracking/export', 'master-tracking-report.xlsx')}
          className="text-sm px-4 py-2 bg-[var(--accent)] text-white rounded-lg hover:opacity-90 shadow-sm"
        >
          Export master report
        </button>
      </header>

      <TrackingSyncPanel onSynced={handleSynced} />

      <div className="flex flex-wrap gap-2">
        {(['recent', 'fast', 'merged'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3.5 py-1.5 text-sm rounded-full capitalize transition-colors ${
              tab === t
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'border border-[var(--border)] bg-white/50 text-[var(--text)] hover:bg-white'
            }`}
          >
            {t === 'recent' ? 'Recent Orders' : t === 'fast' ? 'Fast Tracking' : 'Merged'}
          </button>
        ))}
      </div>

      {tab === 'fast' && (
        <div className="flex gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <input
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            placeholder="Flipkart Order ID"
            className="flex-1 border rounded-lg px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={addFastTrack}
            className="px-4 py-2 bg-[var(--accent)] text-white rounded-lg text-sm hover:opacity-90"
          >
            Add
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-sm">
        <div className="overflow-x-auto max-h-[min(70vh,720px)] overflow-y-auto">
          <table className="w-full text-sm min-w-[1100px]">
            <thead className="sticky top-0 z-10 bg-[var(--surface)] text-[var(--muted)] text-left shadow-[inset_0_-1px_0_var(--border)]">
              <tr>
                <th className="p-3 font-medium">Order ID</th>
                <th className="p-3 font-medium">Account</th>
                <th className="p-3 font-medium">Product</th>
                <th className="p-3 font-medium">Qty</th>
                <th className="p-3 font-medium">Amount</th>
                <th className="p-3 font-medium">Payment</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Return</th>
                <th className="p-3 font-medium">Refund</th>
                <th className="p-3 font-medium">Pincode</th>
                <th className="p-3 font-medium">GST No.</th>
                <th className="p-3 font-medium">Delivery OTP</th>
                <th className="p-3 font-medium">Tracking ID</th>
                <th className="p-3 font-medium">Source</th>
              </tr>
            </thead>
            <tbody className="bg-white/40">
              {loading && entries.length === 0 ? (
                <tr>
                  <td colSpan={14} className="p-10 text-center text-[var(--muted)]">
                    Loading orders…
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={14} className="p-10 text-center text-[var(--muted)]">
                    No orders yet — select an account above and click Run to sync from Flipkart.
                  </td>
                </tr>
              ) : (
                entries.map((e) => (
                  <tr key={e.id} className="border-t border-[var(--border)]/70 hover:bg-white/70 transition-colors">
                    <td className="p-3 font-mono text-xs whitespace-nowrap">{e.flipkartOrderId}</td>
                    <td className="p-3 text-xs max-w-[160px] truncate" title={e.account?.email}>
                      {e.account?.email ?? '—'}
                    </td>
                    <td className="p-3 max-w-[180px] truncate" title={e.orderItemName ?? undefined}>
                      {e.orderItemName ?? '—'}
                    </td>
                    <td className="p-3 tabular-nums">{e.quantity != null ? e.quantity : '—'}</td>
                    <td className="p-3 tabular-nums whitespace-nowrap">{formatAmount(e.amount)}</td>
                    <td className="p-3 text-xs">{e.paymentMode ?? '—'}</td>
                    <td className="p-3">
                      <span
                        className={`inline-flex max-w-[200px] truncate px-2 py-0.5 rounded-full text-[11px] font-medium ${deliveryStatusClass(e.deliveryStatus)}`}
                        title={e.deliveryStatus ?? undefined}
                      >
                        {e.deliveryStatus ?? '—'}
                      </span>
                    </td>
                    <td className="p-3">
                      <select
                        value={e.returnStatus ?? 'None'}
                        onChange={(ev) => updateReturnRefund(e.id, { returnStatus: ev.target.value })}
                        className="border rounded-md px-1.5 py-0.5 text-xs"
                      >
                        {RETURN_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3">
                      <select
                        value={e.refundStatus ?? 'None'}
                        onChange={(ev) => updateReturnRefund(e.id, { refundStatus: ev.target.value })}
                        className="border rounded-md px-1.5 py-0.5 text-xs"
                      >
                        {REFUND_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3 tabular-nums">{e.pinCode ?? '—'}</td>
                    <td className="p-3 font-mono text-xs">{e.gstNumber ?? '—'}</td>
                    <td className="p-3 text-orange-700 font-mono">{e.deliveryOtp ?? '—'}</td>
                    <td className="p-3 text-xs max-w-[240px] font-mono" title={formatTrackingId(e)}>
                      <span
                        className={`block truncate ${
                          /cancelled/i.test(e.deliveryStatus ?? '') && !e.trackingId
                            ? 'text-[var(--muted)] italic font-sans'
                            : ''
                        }`}
                      >
                        {formatTrackingId(e)}
                      </span>
                    </td>
                    <td className="p-3 text-xs">{e.source}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--muted)]">
        <span>{total === 0 ? '0 orders' : `Showing ${from}–${to} of ${total.toLocaleString()} order(s)`}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-white/50 disabled:opacity-40 hover:bg-white"
          >
            Previous
          </button>
          <span className="text-xs tabular-nums">
            Page {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-white/50 disabled:opacity-40 hover:bg-white"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
