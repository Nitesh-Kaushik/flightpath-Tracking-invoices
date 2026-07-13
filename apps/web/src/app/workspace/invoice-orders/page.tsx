'use client';

import { useEffect, useState, useRef } from 'react';
import { apiFetch } from '@/lib/api';
import { getApiBase } from '@/lib/api-base';

interface Invoice {
  id: string;
  orderId?: string;
  invoiceNo?: string;
  trackingId?: string;
  shippingAddress?: string;
  totalAmount?: number;
  gstNumber?: string;
  parsedAt: string;
}

export default function InvoiceOrdersPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiFetch<Invoice[]>('/api/invoices').then(setInvoices);
  }, []);

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function uploadPdfs(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files?.length) return;
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append('pdfs', f));
    const token = localStorage.getItem('accessToken');
    const res = await fetch(`${getApiBase()}/api/invoices/parse`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    });
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'invoices-parsed.xlsx';
      a.click();
      apiFetch<Invoice[]>('/api/invoices').then(setInvoices);
    }
  }

  function downloadSelected() {
    const rows = invoices.filter((i) => selected.has(i.id));
    const header = ['order_id', 'invoice_no', 'tracking_id', 'total_amount', 'gst_number', 'shipping_address', 'parsed_at'];
    const csv = [
      header.join(','),
      ...rows.map((i) => [
        i.orderId ?? '',
        i.invoiceNo ?? '',
        i.trackingId ?? '',
        i.totalAmount ?? '',
        i.gstNumber ?? '',
        `"${(i.shippingAddress ?? '').replace(/"/g, '""')}"`,
        i.parsedAt,
      ].join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'selected-invoices.csv';
    a.click();
  }

  return (
    <div className="space-y-6">
      <header className="flex justify-between items-start">
        <div>
          <h2 className="text-2xl font-semibold">Invoice Orders</h2>
          <p className="text-slate-500 text-sm">Delivered orders — parse PDFs or download selected</p>
        </div>
        <div className="flex gap-2">
          <input ref={fileRef} type="file" accept=".pdf" multiple className="hidden" onChange={uploadPdfs} />
          <button type="button" onClick={() => fileRef.current?.click()}
            className="px-3 py-1.5 text-sm rounded-lg border border-[var(--border)] hover:bg-slate-100">
            Upload PDFs
          </button>
          <button type="button" onClick={downloadSelected} disabled={selected.size === 0}
            className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50">
            Download Selected ({selected.size})
          </button>
        </div>
      </header>

      <div className="rounded-xl border border-[var(--border)] overflow-x-auto">
        <table className="w-full text-sm min-w-[700px]">
          <thead className="bg-[var(--surface)] text-slate-500 text-left">
            <tr>
              <th className="p-3 w-8" />
              <th className="p-3">Order ID</th>
              <th className="p-3">Invoice No</th>
              <th className="p-3">Tracking ID</th>
              <th className="p-3">Total</th>
              <th className="p-3">GST</th>
              <th className="p-3">Shipping Address</th>
              <th className="p-3">Parsed</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} className="border-t border-[var(--border)]">
                <td className="p-3">
                  <input type="checkbox" checked={selected.has(inv.id)} onChange={() => toggleSelect(inv.id)} />
                </td>
                <td className="p-3 font-mono text-xs">{inv.orderId ?? '—'}</td>
                <td className="p-3">{inv.invoiceNo ?? '—'}</td>
                <td className="p-3 font-mono text-xs">{inv.trackingId ?? '—'}</td>
                <td className="p-3">{inv.totalAmount ? `₹${inv.totalAmount}` : '—'}</td>
                <td className="p-3">{inv.gstNumber ?? '—'}</td>
                <td className="p-3 text-xs max-w-[200px] truncate">{inv.shippingAddress ?? '—'}</td>
                <td className="p-3">{new Date(inv.parsedAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
