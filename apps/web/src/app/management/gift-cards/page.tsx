'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';
import { CrudTable } from '@/components/crud/crud-table';
import { ImportExportButtons } from '@/components/crud/import-export';

interface GiftCard { id: string; giftCardNo: string; balance?: number }
interface Account {
  id: string;
  email: string;
}
export default function GiftCardsPage() {
  const [rows, setRows] = useState<GiftCard[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountSearch, setAccountSearch] = useState('');
const [selectedAccountId, setSelectedAccountId] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ giftCardNo: '', giftCardPassword: '', balance: '' });
 
const [selectedGiftCardIds, setSelectedGiftCardIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const [giftCards, accountList] = await Promise.all([
  apiFetch<GiftCard[]>('/api/gift-cards'),
  apiFetch<Account[]>('/api/accounts'),
]);

setRows(giftCards);
setAccounts(accountList);
    setLoading(false);
  }, []);

  const filteredAccounts = accounts.filter((account) =>
  account.email.toLowerCase().includes(accountSearch.toLowerCase())
);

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
async function handleClear() {
  if (selectedGiftCardIds.length === 0) return;

  await Promise.all(
    selectedGiftCardIds.map((id) =>
      apiFetch(`/api/gift-cards/${id}`, {
        method: 'DELETE',
      })
    )
  );

  setSelectedGiftCardIds([]);
  load();
}

async function handleRun() {
  if (!selectedAccountId) return;

  if (selectedGiftCardIds.length === 0) return;

  try {
    const result = await apiFetch<{ message: string; result: unknown }>('/api/gift-cards/run-automation', {
      method: 'POST',
      body: JSON.stringify({
        accountId: selectedAccountId,
        giftCardIds: selectedGiftCardIds,
      }),
    });

    alert(`Automation completed!\n${result.message}\n\nCheck account SuperCoin & Wallet balances in Accounts page.`);
  } catch (err) {
    alert('Automation failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
  }

  load();
}
  return (
    <>
      <CrudTable
        title="Gift Cards"
        subtitle="Encrypted gift card credentials"
        loading={loading}
        rows={rows}
          selectedIds={selectedGiftCardIds}
onSelectedIdsChange={setSelectedGiftCardIds}
        columns={[
          { key: 'giftCardNo', label: 'Card No' },
          { key: 'balance', label: 'Balance', render: (r) => r.balance != null ? `₹${r.balance}` : '—' },
        ]}
        toolbar={  <div className="flex items-center justify-between w-full">
    <div className="flex items-center gap-2">
      <div className="relative w-72">
  <input
    type="text"
    placeholder="Search account..."
    value={accountSearch}
    onChange={(e) => setAccountSearch(e.target.value)}
    className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
  />

  {accountSearch && (
    <div className="absolute z-50 mt-1 w-full max-h-56 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-lg">
      {filteredAccounts.map((account) => (
        <button
          key={account.id}
          type="button"
          onClick={() => {
            setSelectedAccountId(account.id);
            setAccountSearch(account.email);
          }}
          className="block w-full px-3 py-2 text-left hover:bg-slate-200"
        >
          {account.email}
        </button>
      ))}
    </div>
  )}
</div>
      <button
  onClick={handleRun}
  disabled={
    !selectedAccountId ||
    selectedGiftCardIds.length === 0
  }
  className="bg-green-600 hover:bg-green-700 rounded-lg px-4 py-2 text-sm text-white disabled:opacity-50"
>
  Run
</button>

      <button
        onClick={handleClear}
        disabled={selectedGiftCardIds.length === 0}
        className="bg-red-600 hover:bg-red-700 rounded-lg px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        Clear
      </button>
    </div>

    <ImportExportButtons
      exportPath="/api/gift-cards/export"
      exportFilename="gift-cards.xlsx"
      onImport={handleImport}
    />
  </div>
}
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
              <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm">Save</button>
              <button type="button" onClick={() => setShowModal(false)} className="flex-1 border rounded-lg py-2 text-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
