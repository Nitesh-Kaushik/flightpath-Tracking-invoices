'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';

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
}

export default function ProcessingOrdersPage() {
  const [runs, setRuns] = useState<OrderRun[]>([]);
  const [concurrency, setConcurrency] = useState(2);

  const load = useCallback(async () => {
    setRuns(await apiFetch<OrderRun[]>('/api/order-runs'));
  }, []);

  useEffect(() => {
    load();
    apiFetch<{ limit: number }>('/api/settings/concurrency').then((d) => setConcurrency(d.limit));
    const interval = setInterval(load, 8000);
    return () => clearInterval(interval);
  }, [load]);

  async function saveConcurrency(limit: number) {
    setConcurrency(limit);
    await apiFetch('/api/settings/concurrency', {
      method: 'PATCH',
      body: JSON.stringify({ limit }),
    });
  }

  async function retryRun(id: string) {
    await apiFetch(`/api/order-runs/${id}/retry`, { method: 'POST' });
    load();
  }

  const STATUS_BADGE: Record<string, string> = {
    Queued: 'bg-gray-600',
    LoggingIn: 'bg-blue-600',
    InCart: 'bg-indigo-600',
    ApplyingOffers: 'bg-purple-600',
    Payment: 'bg-yellow-600',
    PlacingOrder: 'bg-amber-600',
    Success: 'bg-green-600',
    Failed: 'bg-red-600',
    CaptchaBlocked: 'bg-orange-600',
    ManualIntervention: 'bg-orange-600',
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Processing Orders</h2>
          <p className="text-gray-500 text-sm">Live queue with concurrent execution control</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm text-gray-400">Concurrent Orders</label>
          <select
            value={concurrency}
            onChange={(e) => saveConcurrency(Number(e.target.value))}
            className="bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-1.5 text-sm"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
      </header>

      <div className="rounded-xl border border-[var(--border)] overflow-x-auto">
        <table className="w-full text-sm min-w-[800px]">
          <thead className="bg-[var(--surface)] text-gray-400 text-left">
            <tr>
              <th className="p-3">Run ID</th>
              <th className="p-3">Product</th>
              <th className="p-3">Accounts</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Iteration</th>
              <th className="p-3">Flipkart Order</th>
              <th className="p-3">Status</th>
              <th className="p-3">Error</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {runs.map((run) => (
              <tr key={run.id} className="border-t border-[var(--border)]">
                <td className="p-3 font-mono text-xs">{run.id.slice(0, 10)}…</td>
                <td className="p-3 max-w-[160px] truncate text-xs">{run.productUrl}</td>
                <td className="p-3 text-xs">{run.accountEmails.join(', ')}</td>
                <td className="p-3">{run.paymentOption}</td>
                <td className="p-3">{run.currentIteration}/{run.repeatCount}</td>
                <td className="p-3 font-mono text-xs">{run.flipkartOrderId ?? '—'}</td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 rounded text-xs ${STATUS_BADGE[run.status] ?? 'bg-gray-600'}`}>
                    {run.status}
                  </span>
                </td>
                <td className="p-3 text-xs text-red-400 max-w-[120px] truncate">{run.errorMessage ?? '—'}</td>
                <td className="p-3">
                  {['Failed', 'CaptchaBlocked', 'ManualIntervention', 'ConstraintFailed'].includes(run.status) && (
                    <button type="button" onClick={() => retryRun(run.id)}
                      className="text-xs text-blue-400 hover:underline">Retry</button>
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
