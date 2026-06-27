'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';
import { CrudTable } from '@/components/crud/crud-table';
import { ImportExportButtons } from '@/components/crud/import-export';

interface GiftCard { id: string; giftCardNo: string; balance?: number }

export default function GiftCardsPage() {
  const [rows, setRows] = useState<GiftCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ giftCardNo: '', giftCardPassword: '', balance: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setRows(await apiFetch<GiftCard[]>('/api/gift-cards'));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleImport(data: Record<string, unknown>[]) {
    const rows = data.map((r) => ({
      giftCardNo: r.gift_card_no ?? r.giftCardNo,
      giftCardPassword: r.gift_card_password ?? r.giftCardPassword ?? r.password,
      balance: r.balance != null && r.balance !== '' ? Number(r.balance) : undefined,
    }));
    await apiFetch('/api/gift-cards/import', { method: 'POST', body: JSON.stringify(rows) });
    load();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/gift-cards', {
      method: 'POST',
      body: JSON.stringify({
        giftCardNo: form.giftCardNo,
        giftCardPassword: form.giftCardPassword,
        balance: form.balance ? Number(form.balance) : undefined,
      }),
    });
    setShowModal(false);
    setForm({ giftCardNo: '', giftCardPassword: '', balance: '' });
    load();
  }

  return (
    <>
      <CrudTable
        title="Gift Cards"
        subtitle="Encrypted gift card credentials"
        loading={loading}
        rows={rows}
        columns={[
          { key: 'giftCardNo', label: 'Card No' },
          { key: 'balance', label: 'Balance', render: (r) => r.balance != null ? `₹${r.balance}` : '—' },
        ]}
        toolbar={<ImportExportButtons exportPath="/api/gift-cards/export" exportFilename="gift-cards.xlsx" onImport={handleImport} />}
        onCreate={() => setShowModal(true)}
        createLabel="Add Gift Card"
        onDelete={(id) => apiFetch(`/api/gift-cards/${id}`, { method: 'DELETE' }).then(load)}
      />

      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <form onSubmit={handleCreate} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 w-full max-w-md space-y-3">
            <h3 className="font-semibold">Add Gift Card</h3>
            <input placeholder="Gift card number" value={form.giftCardNo} onChange={(e) => setForm({ ...form, giftCardNo: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" required />
            <input placeholder="Password / PIN" type="password" value={form.giftCardPassword} onChange={(e) => setForm({ ...form, giftCardPassword: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" required />
            <input placeholder="Balance (optional)" type="number" value={form.balance} onChange={(e) => setForm({ ...form, balance: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 bg-blue-600 rounded-lg py-2 text-sm">Save</button>
              <button type="button" onClick={() => setShowModal(false)} className="flex-1 border rounded-lg py-2 text-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
