'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Play, RefreshCw } from 'lucide-react';
import { io } from 'socket.io-client';
import { apiFetch } from '@/lib/api';
import { getSocketUrl } from '@/lib/api-base';

interface OrderRun {
  id: string;
  productUrl: string;
  status: string;
  accountEmails: string[];
  paymentOption: string;
  currentIteration: number;
  repeatCount: number;
  flipkartOrderId?: string;
  errorMessage?: string;
  cartTotal?: number;
}

interface PendingOtpSession {
  id: string;
  accountEmail: string;
  expiresAt: string;
}

const RUNNABLE = ['Pending', 'Failed', 'ConstraintFailed', 'CaptchaBlocked', 'ManualIntervention', 'Cancelled'];

const ACTIVE = ['Queued', 'LoggingIn', 'InCart', 'ApplyingOffers', 'Payment', 'PlacingOrder', 'ManualIntervention'];

const STATUS_BADGE: Record<string, string> = {
  Pending: 'bg-slate-500 text-white',
  Queued: 'bg-slate-400 text-white animate-pulse',
  LoggingIn: 'bg-blue-600 text-white animate-pulse',
  InCart: 'bg-indigo-600 text-white animate-pulse',
  ApplyingOffers: 'bg-purple-600 text-white animate-pulse',
  Payment: 'bg-yellow-600 text-white animate-pulse',
  PlacingOrder: 'bg-amber-600 text-white animate-pulse',
  Success: 'bg-green-600 text-white',
  Failed: 'bg-red-600 text-white',
  CaptchaBlocked: 'bg-orange-600 text-white',
  ManualIntervention: 'bg-violet-600 text-white animate-pulse',
  ConstraintFailed: 'bg-red-700 text-white',
  Cancelled: 'bg-slate-200 text-slate-700',
};

const STATUS_HINT: Record<string, string> = {
  Pending: 'Ready — click Run',
  Queued: 'Starting bot…',
  LoggingIn: 'Login / OTP — paste OTP below or type in Chrome',
  InCart: 'Product page → bank offer / buy button → checkout',
  ApplyingOffers: 'Coupons / SuperCoins',
  Payment: 'Selecting payment method',
  PlacingOrder: 'Confirming order…',
  Success: 'Order complete',
  Failed: 'Check error — click Run to retry',
  ManualIntervention: 'Playwright demo — manually show steps in Chrome (purple banner)',
};

function OtpSubmitRow({ runId, onSubmitted }: { runId: string; onSubmitted: () => void }) {
  const [session, setSession] = useState<PendingOtpSession | null>(null);
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const poll = () => {
      apiFetch<{ session: PendingOtpSession | null }>(`/api/order-runs/${runId}/otp/pending`)
        .then((d) => setSession(d.session))
        .catch(() => setSession(null));
    };
    poll();
    const interval = setInterval(poll, 1000);
    return () => clearInterval(interval);
  }, [runId]);

  if (!session) return null;

  async function submit() {
    if (otp.length !== 6) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/order-runs/${runId}/otp/manual`, {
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
        OTP for {session.accountEmail} — paste here OR type in the Chrome window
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

interface BankOfferOption {
  index: number;
  label: string;
  discount: number;
  bestValue: boolean;
}

function BankOfferSubmitRow({ runId, onSubmitted }: { runId: string; onSubmitted: () => void }) {
  const [offers, setOffers] = useState<BankOfferOption[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const poll = () => {
      apiFetch<{ offers: BankOfferOption[] | null }>(`/api/order-runs/${runId}/bank-offers/pending`)
        .then((d) => {
          setOffers(d.offers);
          if (d.offers?.length) {
            setSelected((prev) => {
              if (prev !== null) return prev;
              const best = [...d.offers!].sort((a, b) => b.discount - a.discount)[0];
              return best.index;
            });
          }
        })
        .catch(() => setOffers(null));
    };
    poll();
    const interval = setInterval(poll, 1000);
    return () => clearInterval(interval);
  }, [runId]);

  if (!offers?.length) return null;

  async function submit() {
    if (selected === null) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/order-runs/${runId}/bank-offers/select`, {
        method: 'POST',
        body: JSON.stringify({ offerIndex: selected }),
      });
      setOffers(null);
      onSubmitted();
    } catch (err) {
      alert('Bank offer select failed: ' + (err instanceof Error ? err.message : 'Unknown'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-2 rounded-lg border border-sky-500/60 bg-sky-500/10 p-2 space-y-2 max-w-md">
      <p className="text-xs text-sky-200 font-medium">
        Bank offers found — pick one (auto-picks highest ₹ discount after 3 min if you don&apos;t)
      </p>
      <div className="space-y-1 max-h-32 overflow-y-auto">
        {[...offers].sort((a, b) => b.discount - a.discount).map((o) => (
          <label key={o.index} className="flex items-start gap-2 text-xs cursor-pointer">
            <input
              type="radio"
              name={`bank-offer-${runId}`}
              checked={selected === o.index}
              onChange={() => setSelected(o.index)}
              className="mt-0.5"
            />
            <span>
              {o.bestValue && <span className="text-amber-300 mr-1">★ Best</span>}
              {o.discount > 0 && <span className="text-green-300 mr-1">₹{o.discount} off</span>}
              {o.label.slice(0, 90)}{o.label.length > 90 ? '…' : ''}
            </span>
          </label>
        ))}
      </div>
      <button
        type="button"
        disabled={selected === null || submitting}
        onClick={submit}
        className="px-3 py-1 text-xs rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-40"
      >
        {submitting ? '…' : 'Apply Selected Offer'}
      </button>
    </div>
  );
}

function ProcessingContent() {
  const searchParams = useSearchParams();
  const addedId = searchParams.get('added');

  const [runs, setRuns] = useState<OrderRun[]>([]);
  const [concurrency, setConcurrency] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [redisOk, setRedisOk] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    try {
      setRuns(await apiFetch<OrderRun[]>('/api/order-runs'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch(`${getSocketUrl()}/health`)
      .then((r) => r.json())
      .then((h: { redis?: boolean }) => setRedisOk(h.redis ?? null))
      .catch(() => setRedisOk(null));
    load();
    apiFetch<{ limit: number }>('/api/settings/concurrency').then((d) => setConcurrency(d.limit));
    const interval = setInterval(load, 5000);

    const socket = io(getSocketUrl());
    socket.on('order:status', () => load());
    socket.on('notification', () => load());

    return () => {
      clearInterval(interval);
      socket.disconnect();
    };
  }, [load]);

  useEffect(() => {
    if (addedId) {
      setSelected(new Set([addedId]));
    }
  }, [addedId]);

  async function saveConcurrency(limit: number) {
    setConcurrency(limit);
    await apiFetch('/api/settings/concurrency', {
      method: 'PATCH',
      body: JSON.stringify({ limit }),
    });
  }

  const runnableRuns = runs.filter((r) => RUNNABLE.includes(r.status));
  const selectedRunnable = [...selected].filter((id) => runnableRuns.some((r) => r.id === id));
  const activeRun = runs.find((r) => ACTIVE.includes(r.status));
  const pendingCount = runs.filter((r) => r.status === 'Pending').length;
  const waitingOtp = runs.some((r) => r.status === 'LoggingIn');
  const waitingBankOffer = runs.some((r) => r.status === 'InCart');

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedRunnable.length === runnableRuns.length && runnableRuns.length > 0) {
      setSelected(new Set());
    } else {
      setSelected(new Set(runnableRuns.map((r) => r.id)));
    }
  }

  async function runOrders(ids: string[]) {
    if (ids.length === 0) return;
    setRunning(true);
    try {
      if (ids.length === 1) {
        await apiFetch(`/api/order-runs/${ids[0]}/run`, { method: 'POST' });
      } else {
        await apiFetch('/api/order-runs/run-batch', {
          method: 'POST',
          body: JSON.stringify({ runIds: ids }),
        });
      }
      setSelected(new Set());
      await load();
    } catch (err) {
      alert('Run failed: ' + (err instanceof Error ? err.message : 'Unknown'));
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-2xl font-semibold">Processing Orders</h2>
          <p className="text-slate-500 text-sm">
            Full flow: OTP login → product → cart → address → GST → offers → payment → order placed
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" onClick={load} className="p-2 rounded-lg border border-[var(--border)] hover:bg-slate-100" title="Refresh">
            <RefreshCw size={16} />
          </button>
          <label className="text-sm text-slate-500">Concurrent</label>
          <select
            value={concurrency}
            onChange={(e) => saveConcurrency(Number(e.target.value))}
            className="bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-1.5 text-sm"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={running || selectedRunnable.length === 0}
            onClick={() => runOrders(selectedRunnable)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-green-600 hover:bg-green-500 disabled:opacity-40 text-sm font-medium"
          >
            <Play size={16} />
            {running ? 'Starting…' : `Run Selected (${selectedRunnable.length})`}
          </button>
        </div>
      </header>

      {activeRun && (
        <div className="rounded-lg border border-indigo-500/50 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-800">
          <strong>Bot running:</strong> {activeRun.status} — {STATUS_HINT[activeRun.status] ?? 'In progress…'}
          {activeRun.cartTotal != null && ` · Cart ₹${activeRun.cartTotal}`}
        </div>
      )}

      {redisOk === false && (
        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Redis queue is off — orders run directly in the API (Chrome should open when you click Run). Start Memurai for queue mode.
        </div>
      )}

      {pendingCount > 0 && !activeRun && (
        <div className="rounded-lg border border-blue-500/50 bg-blue-500/10 px-4 py-3 text-sm text-blue-200">
          {pendingCount} order{pendingCount > 1 ? 's' : ''} pending. Select and click <strong>Run Selected</strong>.
        </div>
      )}

      {waitingBankOffer && (
        <div className="rounded-lg border border-sky-500/50 bg-sky-500/10 px-4 py-3 text-sm text-sky-200">
          Bank offer selection — pick an offer in the blue box below when the bot pauses on the product page.
        </div>
      )}

      {waitingOtp && (
        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          OTP required — paste in yellow box below or type directly in the Chrome window. Bot continues automatically after verify.
        </div>
      )}

      <div className="rounded-xl border border-[var(--border)] overflow-x-auto">
        <table className="w-full text-sm min-w-[960px]">
          <thead className="bg-[var(--surface)] text-slate-500 text-left">
            <tr>
              <th className="p-3 w-10">
                <input
                  type="checkbox"
                  checked={runnableRuns.length > 0 && selectedRunnable.length === runnableRuns.length}
                  onChange={toggleSelectAll}
                />
              </th>
              <th className="p-3">Run ID</th>
              <th className="p-3">Product</th>
              <th className="p-3">Accounts</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Iter</th>
              <th className="p-3">Order ID</th>
              <th className="p-3">Status</th>
              <th className="p-3">Error</th>
              <th className="p-3">Run</th>
            </tr>
          </thead>
          <tbody>
            {loading && runs.length === 0 && (
              <tr>
                <td colSpan={10} className="p-8 text-center text-slate-500">Loading…</td>
              </tr>
            )}
            {!loading && runs.length === 0 && (
              <tr>
                <td colSpan={10} className="p-8 text-center text-slate-500">
                  No orders. Add from <strong>Checkout</strong> → appears here as Pending → Run to buy.
                </td>
              </tr>
            )}
            {runs.map((run) => (
              <tr
                key={run.id}
                className={`border-t border-[var(--border)] ${run.id === addedId ? 'bg-blue-500/5' : ''} ${ACTIVE.includes(run.status) ? 'bg-indigo-500/5' : ''}`}
              >
                <td className="p-3">
                  {RUNNABLE.includes(run.status) && (
                    <input type="checkbox" checked={selected.has(run.id)} onChange={() => toggleSelect(run.id)} />
                  )}
                </td>
                <td className="p-3 font-mono text-xs">{run.id.slice(0, 10)}…</td>
                <td className="p-3 max-w-[140px] truncate text-xs" title={run.productUrl}>{run.productUrl}</td>
                <td className="p-3 text-xs max-w-[120px] truncate">{(run.accountEmails ?? []).join(', ')}</td>
                <td className="p-3">{run.paymentOption}</td>
                <td className="p-3">{run.currentIteration}/{run.repeatCount}</td>
                <td className="p-3 font-mono text-xs text-green-400">{run.flipkartOrderId ?? '—'}</td>
                <td className="p-3 min-w-[140px]">
                  <span className={`px-2 py-0.5 rounded text-xs ${STATUS_BADGE[run.status] ?? 'bg-slate-400 text-white'}`}>
                    {run.status}
                  </span>
                  <p className="text-[10px] text-slate-500 mt-0.5">{STATUS_HINT[run.status]}</p>
                  {run.status === 'LoggingIn' && <OtpSubmitRow runId={run.id} onSubmitted={load} />}
                  {run.status === 'InCart' && <BankOfferSubmitRow runId={run.id} onSubmitted={load} />}
                  {run.status === 'ManualIntervention' && (
                    <div className="mt-2 rounded-lg border border-violet-500/60 bg-violet-500/10 p-2 space-y-1">
                      <p className="text-xs text-violet-200 font-medium">
                        Playwright demo — Chrome me purple banner dikhega. Bot ruka hai; manually steps dikhao.
                      </p>
                      <p className="text-[10px] text-violet-300">Browser band karo jab demo khatam ho. Log file error column me dikhegi.</p>
                    </div>
                  )}
                </td>
                <td className="p-3 text-xs text-red-400 max-w-[140px] truncate" title={run.errorMessage}>{run.errorMessage ?? '—'}</td>
                <td className="p-3">
                  {RUNNABLE.includes(run.status) && (
                    <button
                      type="button"
                      disabled={running || !!activeRun}
                      onClick={() => runOrders([run.id])}
                      className="text-xs text-green-400 hover:underline disabled:opacity-40"
                      title={activeRun ? 'Wait for current run to finish' : 'Start bot'}
                    >
                      Run
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ProcessingOrdersPage() {
  return (
    <Suspense fallback={<div className="p-8 text-slate-500">Loading…</div>}>
      <ProcessingContent />
    </Suspense>
  );
}
