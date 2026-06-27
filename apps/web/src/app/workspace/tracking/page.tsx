'use client';

import { useEffect, useState } from 'react';
import { apiFetch, downloadExport } from '@/lib/api';

const RETURN_STATUSES = ['None', 'ReturnRequested', 'InTransit', 'Returned', 'Rejected'] as const;
const REFUND_STATUSES = ['None', 'Pending', 'Processed', 'Failed'] as const;

interface TrackingEntry {
  id: string;
  flipkartOrderId: string;
  deliveryStatus?: string;
  pinCode?: string;
  gstNumber?: string;
  deliveryOtp?: string;
  trackingId?: string;
  orderItemName?: string;
  amount?: number;
  source: string;
  returnStatus?: string;
  refundStatus?: string;
  returnNotes?: string;
  account?: { email: string };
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
              <th className="p-3">Amount</th>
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
                <td className="p-3">{e.amount != null ? `₹${e.amount}` : '—'}</td>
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
