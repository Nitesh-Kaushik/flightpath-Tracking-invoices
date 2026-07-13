'use client';

import { useCallback, useEffect, useState } from 'react';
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

interface TrackingEntry {
  id: string;
  flipkartOrderId: string;
  deliveryStatus?: string;
  pinCode?: string;
  gstNumber?: string;
  deliveryOtp?: string;
  trackingId?: string;
  orderItemName?: string;
  quantity?: number;
  amount?: number;
  paymentMode?: string;
  source: string;
  returnStatus?: string;
  refundStatus?: string;
  returnNotes?: string;
  account?: { email: string };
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
  Queued: 'bg-slate-400 text-white animate-pulse',
  LoggingIn: 'bg-blue-600 text-white animate-pulse',
  Running: 'bg-indigo-600 text-white animate-pulse',
  Success: 'bg-green-600 text-white',
  Failed: 'bg-red-600 text-white',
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

interface PendingOtpSession {
  id: string;
  accountEmail: string;
  expiresAt: string;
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
    <div className="mt-2 rounded-lg border border-amber-500/60 bg-amber-500/10 p-2 space-y-1">
      <p className="text-xs text-amber-300 font-medium">
        OTP for {session.accountEmail} — Instamail auto-fill running, or paste here / type in Chrome
      </p>
      <div className="flex items-center gap-2">
        <input
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="6-digit OTP"
          className="w-32 bg-[var(--surface)] border border-amber-600/50 rounded px-2 py-1 text-sm font-mono"
          autoFocus
        />
        <button
          type="button"
          disabled={otp.length !== 6 || submitting}
          onClick={submit}
          className="px-3 py-1 text-xs rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-40"
        >
          {submitting ? '…' : 'Submit OTP'}
        </button>
      </div>
    </div>
  );
}

const ACTIVE_SYNC_STATUSES: TrackingSyncRun['status'][] = ['Queued', 'LoggingIn', 'Running'];
const STOPPABLE_SYNC_STATUSES: TrackingSyncRun['status'][] = ['Queued', 'LoggingIn', 'Running'];

function TrackingSyncPanel({ onSynced }: { onSynced: () => void }) {
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountId, setAccountId] = useState('');
  const [period, setPeriod] = useState<string>('30d');
  const [runs, setRuns] = useState<TrackingSyncRun[]>([]);
  const [starting, setStarting] = useState(false);
  const [stoppingAll, setStoppingAll] = useState(false);
  const [stoppingIds, setStoppingIds] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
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
    await Promise.all([loadRuns(), Promise.resolve(onSynced())]);
    setRefreshing(false);
  }, [loadRuns, onSynced]);

  useEffect(() => {
    void loadRuns();
    const interval = setInterval(loadRuns, 3000);
    return () => clearInterval(interval);
  }, [loadRuns]);

  useEffect(() => {
    const socket = io(getSocketUrl());
    socket.on('tracking-sync:status', () => {
      void loadRuns();
    });
    return () => {
      socket.disconnect();
    };
  }, [loadRuns]);

  const hasActiveRun = runs.some((r) => ACTIVE_SYNC_STATUSES.includes(r.status));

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
        STOPPABLE_SYNC_STATUSES.includes(r.status as typeof STOPPABLE_SYNC_STATUSES[number])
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

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Sync Orders from Flipkart</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Select account and period, then Run — opens Flipkart in Chrome, fills email, fetches OTP from Instamail
            automatically (same as Processing Orders), then scrapes order tracking.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={refreshing}
            className="text-xs px-3 py-1.5 rounded-lg border border-[var(--border)] hover:bg-slate-100 disabled:opacity-60"
            title="Refresh sync status and table"
          >
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <button
            type="button"
            disabled={stoppingAll || (!hasActiveRun && !runs.some((r) => STOPPABLE_SYNC_STATUSES.includes(r.status as typeof STOPPABLE_SYNC_STATUSES[number])))}
            onClick={() => void stopAll()}
            className="text-xs px-3 py-1.5 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-40"
            title="Stop every running / queued sync and close Chrome"
          >
            {stoppingAll ? 'Stopping…' : 'Stop All'}
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}
      {redisOk === false && (
        <p className="text-xs text-amber-400">
          Redis queue is off — sync runs directly in the API (Chrome should still open). Start Memurai service for queue mode.
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-xs text-slate-500">Account</span>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm min-w-[220px]"
          >
            <option value="">Select account</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.email}</option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-xs text-slate-500">Period</span>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
          >
            {SYNC_PERIODS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
        </label>

        <button
          type="button"
          disabled={starting || hasActiveRun || stoppingAll || !accountId}
          onClick={() => void startSync()}
          className="px-4 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
          title={hasActiveRun ? 'Wait for the current sync to finish (or Stop it first)' : undefined}
        >
          {starting ? 'Starting…' : 'Run'}
        </button>
      </div>

      {runs.length > 0 && (
        <div className="space-y-2">
          {runs.map((r) => (
            <div key={r.id} className="rounded-lg border border-[var(--border)] p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{r.account?.email ?? r.accountId}</span>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-xs ${SYNC_STATUS_BADGE[r.status] ?? 'bg-slate-400 text-white'}`}>
                    {r.status}
                  </span>
                  {STOPPABLE_SYNC_STATUSES.includes(r.status) && (
                    <button
                      type="button"
                      disabled={stoppingIds.has(r.id) || stoppingAll}
                      onClick={() => void stopRun(r.id)}
                      className="text-xs px-2 py-0.5 rounded border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-40"
                    >
                      {stoppingIds.has(r.id) ? 'Stopping…' : 'Stop'}
                    </button>
                  )}
                  {r.status === 'Cancelled' && (
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-700">Cancelled</span>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {r.status === 'Success'
                  ? `Done — ${r.ordersScraped} order(s) synced`
                  : r.status === 'Cancelled'
                    ? 'Stopped by user'
                    : SYNC_STATUS_HINT[r.status] ?? r.errorMessage ?? r.message ?? 'Working…'}
              </p>
              {r.ordersScraped > 0 && r.status !== 'Success' && (
                <p className="text-[11px] text-slate-500">{r.ordersScraped} order(s) scraped so far</p>
              )}
              {r.status === 'LoggingIn' && (
                <TrackingOtpRow syncRunId={r.id} onSubmitted={() => void loadRuns()} />
              )}
              {r.status === 'Success' && (
                <button
                  type="button"
                  onClick={onSynced}
                  className="mt-2 text-xs text-blue-400 hover:underline"
                >
                  Refresh table below
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TrackingPage() {
  const [tab, setTab] = useState<'recent' | 'fast' | 'merged'>('merged');
  const [entries, setEntries] = useState<TrackingEntry[]>([]);
  const [orderId, setOrderId] = useState('');

  function reload() {
    const path =
      tab === 'recent' ? '/api/tracking/recent' : tab === 'fast' ? '/api/tracking/fast' : '/api/tracking/merged';
    apiFetch<TrackingEntry[]>(path).then(setEntries);
  }

  useEffect(() => { reload(); }, [tab]);

  async function addFastTrack() {
    if (!orderId) return;
    await apiFetch('/api/tracking/fast', { method: 'POST', body: JSON.stringify({ flipkartOrderId: orderId }) });
    setOrderId('');
    setTab('merged');
  }

  async function updateReturnRefund(id: string, patch: Partial<Pick<TrackingEntry, 'returnStatus' | 'refundStatus' | 'returnNotes'>>) {
    await apiFetch(`/api/tracking/${id}/return-refund`, { method: 'PATCH', body: JSON.stringify(patch) });
    reload();
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Tracking</h2>
          <p className="text-slate-500 text-sm">Multi-tier order tracking with delivery OTP and return/refund status</p>
        </div>
        <button type="button" onClick={() => downloadExport('/api/tracking/export', 'master-tracking-report.xlsx')}
          className="text-sm px-4 py-2 bg-blue-600 text-white rounded-lg">
          Export master report
        </button>
      </header>

      <TrackingSyncPanel onSynced={reload} />

      <div className="flex gap-2">
        {(['recent', 'fast', 'merged'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)}
            className={`px-3 py-1.5 text-sm rounded-lg capitalize ${tab === t ? 'bg-blue-600 text-white' : 'border border-[var(--border)]'}`}>
            {t === 'recent' ? 'Recent Orders' : t === 'fast' ? 'Fast Tracking' : 'Merged'}
          </button>
        ))}
      </div>

      {tab === 'fast' && (
        <div className="flex gap-2">
          <input value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="Flipkart Order ID"
            className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" />
          <button type="button" onClick={addFastTrack} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm">Add</button>
        </div>
      )}

      <div className="rounded-xl border border-[var(--border)] overflow-x-auto">
        <table className="w-full text-sm min-w-[1100px]">
          <thead className="bg-[var(--surface)] text-slate-500 text-left">
            <tr>
              <th className="p-3">Order ID</th>
              <th className="p-3">Account</th>
              <th className="p-3">Product</th>
              <th className="p-3">Qty</th>
              <th className="p-3">Amount</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Status</th>
              <th className="p-3">Return</th>
              <th className="p-3">Refund</th>
              <th className="p-3">Pincode</th>
              <th className="p-3">GST</th>
              <th className="p-3">Delivery OTP</th>
              <th className="p-3">Tracking ID</th>
              <th className="p-3">Source</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-t border-[var(--border)]">
                <td className="p-3 font-mono text-xs">{e.flipkartOrderId}</td>
                <td className="p-3 text-xs">{e.account?.email ?? '—'}</td>
                <td className="p-3 max-w-[140px] truncate">{e.orderItemName ?? '—'}</td>
                <td className="p-3">{e.quantity ?? '—'}</td>
                <td className="p-3">{e.amount != null ? `₹${e.amount}` : '—'}</td>
                <td className="p-3 text-xs">{e.paymentMode ?? '—'}</td>
                <td className="p-3">{e.deliveryStatus ?? '—'}</td>
                <td className="p-3">
                  <select value={e.returnStatus ?? 'None'} onChange={(ev) => updateReturnRefund(e.id, { returnStatus: ev.target.value })}
                    className="bg-[var(--bg)] border border-[var(--border)] rounded px-1 py-0.5 text-xs">
                    {RETURN_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td className="p-3">
                  <select value={e.refundStatus ?? 'None'} onChange={(ev) => updateReturnRefund(e.id, { refundStatus: ev.target.value })}
                    className="bg-[var(--bg)] border border-[var(--border)] rounded px-1 py-0.5 text-xs">
                    {REFUND_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td className="p-3">{e.pinCode ?? '—'}</td>
                <td className="p-3 font-mono text-xs">{e.gstNumber ?? '—'}</td>
                <td className="p-3 text-orange-400 font-mono">{e.deliveryOtp ?? '—'}</td>
                <td className="p-3">{e.trackingId ?? '—'}</td>
                <td className="p-3">{e.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
