'use client';

import { useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { getApiBase } from '@/lib/api-base';

export default function InvoicesManagementPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files?.length) return;
    setUploading(true);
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
    }
    setUploading(false);
  }

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold">Invoice Parser</h2>
        <p className="text-slate-500 text-sm">Upload Flipkart PDF invoices → structured Excel export</p>
      </header>
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-4">
        <input ref={fileRef} type="file" accept=".pdf" multiple className="hidden" onChange={handleUpload} />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
          className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 rounded-lg text-sm font-medium">
          {uploading ? 'Parsing…' : 'Upload PDF Folder'}
        </button>
        <p className="text-xs text-slate-500">Extracts: Order ID, Invoice No, Tracking ID, Address, Total, GST</p>
      </div>
    </div>
  );
}
