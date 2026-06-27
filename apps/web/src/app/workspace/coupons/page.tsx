'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';
import { CrudTable } from '@/components/crud/crud-table';
import { ImportExportButtons } from '@/components/crud/import-export';

interface Coupon {
  id: string;
  coupon: string;
  account: { email: string; superCoinBalance?: number; superCoinUpdatedAt?: string };
}

export default function CouponsPage() {
  const [rows, setRows] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setRows(await apiFetch<Coupon[]>('/api/coupons'));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleImport(data: Record<string, unknown>[]) {
    const rows = data.map((r) => ({ coupon: r.coupon, account: r.account }));
    await apiFetch('/api/coupons/import', { method: 'POST', body: JSON.stringify(rows) });
    load();
  }

  async function refreshSuperCoins() {
    setRefreshing(true);
    try {
      const result = await apiFetch<{ refreshed: number; message: string }>('/api/coupons/refresh-supercoins', { method: 'POST' });
      await load();
      alert(result.message);
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <CrudTable
      title="Coupons & SuperCoins"
      subtitle="Account-mapped promo codes with SuperCoin balances"
      loading={loading}
      rows={rows}
      columns={[
        { key: 'coupon', label: 'Coupon' },
        { key: 'account', label: 'Account', render: (r) => r.account.email },
        { key: 'superCoin', label: 'SuperCoins', render: (r) => r.account.superCoinBalance ?? 0 },
        { key: 'updated', label: 'Balance Updated', render: (r) =>
          r.account.superCoinUpdatedAt ? new Date(r.account.superCoinUpdatedAt).toLocaleString() : '—' },
      ]}
      toolbar={
        <div className="flex gap-2">
          <button type="button" onClick={refreshSuperCoins} disabled={refreshing}
            className="px-3 py-1.5 text-sm rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50">
            {refreshing ? 'Refreshing…' : 'Fetch SuperCoins'}
          </button>
          <ImportExportButtons exportPath="/api/coupons/export" exportFilename="coupons.xlsx" onImport={handleImport} />
        </div>
      }
      onDelete={(id) => apiFetch(`/api/coupons/${id}`, { method: 'DELETE' }).then(load)}
    />
  );
}
