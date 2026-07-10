'use client';

import { useEffect, useState } from 'react';
import { apiFetch, downloadExport } from '@/lib/api';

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
  Queued: 'bg-gray-600 animate-pulse',
  LoggingIn: 'bg-blue-600 animate-pulse',
  Running: 'bg-indigo-600 animate-pulse',
  Success: 'bg-green-600',
  Failed: 'bg-red-600',
  Cancelled: 'bg-gray-700',
};

const ACTIVE_SYNC_STATUSES = ['Queued', 'LoggingIn', 'Running'];

function SyncOtpRow({ otpSessionId, accountEmail, onSubmitted }: { otpSessionId: string; accountEmail?: string; onSubmitted: () => void }) {
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (otp.length !== 6) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/otp-sessions/${otpSessionId}/manual`, {
        method: 'POST',
        body: JSON.stringify({ otp }),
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
        OTP for {accountEmail ?? 'account'} — paste here OR type in the Chrome window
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

function TrackingSyncPanel({ onSynced }: { onSynced: () => void }) {
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountId, setAccountId] = useState('');
  const [period, setPeriod] = useState<string>('30d');
  const [runs, setRuns] = useState<TrackingSyncRun[]>([]);
  const [starting, setStarting] = useState(false);
  const [stoppingAll, setStoppingAll] = useState(false);
  const [stoppingId, setStoppingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<AccountOption[]>('/api/accounts').then(setAccounts).catch(() => {});
  }, []);

  function loadRuns() {
    apiFetch<TrackingSyncRun[]>('/api/tracking/sync').then(setRuns).catch(() => {});
  }

  useEffect(() => {
    loadRuns();
    const interval = setInterval(loadRuns, 2000);
    return () => clearInterval(interval);
  }, []);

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
      loadRuns();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start sync');
    } finally {
      setStarting(false);
    }
  }

  async function stopRun(id: string) {
    setStoppingId(id);
    try {
      await apiFetch(`/api/tracking/sync/${id}/cancel`, { method: 'POST' });
      loadRuns();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to stop run');
    } finally {
      setStoppingId(null);
    }
  }

  async function stopAll() {
    setStoppingAll(true);
    try {
      await apiFetch('/api/tracking/sync/cancel-all', { method: 'POST' });
      loadRuns();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to stop all runs');
    } finally {
      setStoppingAll(false);
    }
  }

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Sync Orders from Flipkart</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Logs into the account (enter OTP below or type in the opened Chrome window), then walks Orders → See All
            Updates from the top, saving order ID, product, and courier tracking (e.g. &quot;Ekart Logistics -
            FMPP4117670199&quot;) until it reaches orders older than the selected period.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadRuns}
            className="text-xs px-3 py-1.5 rounded-lg border border-[var(--border)] hover:bg-white/5"
            title="Refresh sync status"
          >
            Refresh
          </button>
          <button
            type="button"
            disabled={!hasActiveRun || stoppingAll}
            onClick={stopAll}
            className="text-xs px-3 py-1.5 rounded-lg border border-red-700 text-red-400 hover:bg-red-950 disabled:opacity-40"
            title="Stop every running / stuck sync"
          >
            {stoppingAll ? 'Stopping…' : 'Stop All'}
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-xs text-gray-400">Account</span>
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
          <span className="block text-xs text-gray-400">Period</span>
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
          disabled={starting || hasActiveRun || !accountId}
          onClick={startSync}
          className="px-4 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50"
          title={hasActiveRun ? 'Wait for the current sync to finish' : undefined}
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
                  <span className={`px-2 py-0.5 rounded text-xs ${SYNC_STATUS_BADGE[r.status] ?? 'bg-gray-600'}`}>
                    {r.status}
                  </span>
                  {ACTIVE_SYNC_STATUSES.includes(r.status) && (
                    <button
                      type="button"
                      disabled={stoppingId === r.id}
                      onClick={() => stopRun(r.id)}
                      className="text-xs px-2 py-0.5 rounded border border-red-700 text-red-400 hover:bg-red-950 disabled:opacity-40"
                    >
                      {stoppingId === r.id ? '…' : 'Stop'}
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-gray-400 mt-1">
                {r.status === 'Success'
                  ? `Done — ${r.ordersScraped} order(s) synced`
                  : r.status === 'Cancelled'
                    ? 'Stopped by user'
                    : r.errorMessage ?? r.message ?? 'Working…'}
              </p>
              {r.ordersScraped > 0 && r.status !== 'Success' && (
                <p className="text-[11px] text-gray-500">{r.ordersScraped} order(s) scraped so far</p>
              )}
              {r.status === 'LoggingIn' && r.otpSessionId && (
                <SyncOtpRow otpSessionId={r.otpSessionId} accountEmail={r.account?.email} onSubmitted={loadRuns} />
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
          <p className="text-gray-500 text-sm">Multi-tier order tracking with delivery OTP and return/refund status</p>
        </div>
        <button type="button" onClick={() => downloadExport('/api/tracking/export', 'master-tracking-report.xlsx')}
          className="text-sm px-4 py-2 bg-blue-600 rounded-lg">
          Export master report
        </button>
      </header>

      <TrackingSyncPanel onSynced={reload} />

      <div className="flex gap-2">
        {(['recent', 'fast', 'merged'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)}
            className={`px-3 py-1.5 text-sm rounded-lg capitalize ${tab === t ? 'bg-blue-600' : 'border border-[var(--border)]'}`}>
            {t === 'recent' ? 'Recent Orders' : t === 'fast' ? 'Fast Tracking' : 'Merged'}
          </button>
        ))}
      </div>

      {tab === 'fast' && (
        <div className="flex gap-2">
          <input value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="Flipkart Order ID"
            className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" />
          <button type="button" onClick={addFastTrack} className="px-4 py-2 bg-blue-600 rounded-lg text-sm">Add</button>
        </div>
      )}

      <div className="rounded-xl border border-[var(--border)] overflow-x-auto">
        <table className="w-full text-sm min-w-[1100px]">
          <thead className="bg-[var(--surface)] text-gray-400 text-left">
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
