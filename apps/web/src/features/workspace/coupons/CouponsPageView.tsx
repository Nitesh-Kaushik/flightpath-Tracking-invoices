'use client';

/**
 * =============================================================================
 * FILE: CouponsPageView.tsx
 * TAB:  Coupons  |  Route: /workspace/coupons
 * OWNER: Ritik (primary)
 *
 * WHAT: List promo codes linked to Flipkart account emails.
 *       Uses shared CrudTable + ImportExportButtons components.
 *
 * API:
 *   GET  /api/coupons         → list
 *   POST /api/coupons/import  → CSV import (columns: coupon, account)
 *   GET  /api/coupons/export  → Excel download
 *   DELETE /api/coupons/:id   → remove row
 *
 * TEAM FAQ:
 *   Q: Where did SuperCoins go?
 *   A: Separate sidebar tab "SuperCoins & Wallet balance" (/workspace/supercoins)
 *
 *   Q: Account email in import not found?
 *   A: Create/import the account on Flipkart Accounts tab first.
 * =============================================================================
 */
import { useEffect, useState, useCallback } from 'react';
import { apiFetchWithRetry } from '@/lib/retry-fetch';
import { CrudTable } from '@/components/crud/crud-table';
import { ImportExportButtons } from '@/components/crud/import-export';
import type { Coupon } from './types';

export function CouponsPageView() {
  const [rows, setRows] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await apiFetchWithRetry<Coupon[]>('/api/coupons'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load coupons');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleImport(data: Record<string, unknown>[]) {
    const mapped = data.map((r) => ({ coupon: r.coupon, account: r.account }));
    await apiFetchWithRetry('/api/coupons/import', { method: 'POST', body: JSON.stringify(mapped) });
    await load();
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="text-sm text-red-400 border border-red-900/50 bg-red-950/30 rounded-lg px-3 py-2">
          {error}
        </div>
      )}
      <CrudTable
        title="Coupons"
        subtitle="Promo codes mapped to Flipkart accounts"
        loading={loading}
        rows={rows}
        columns={[
          { key: 'coupon', label: 'Coupon' },
          { key: 'account', label: 'Account', render: (r) => r.account.email },
        ]}
        toolbar={
          <ImportExportButtons exportPath="/api/coupons/export" exportFilename="coupons.xlsx" onImport={handleImport} />
        }
        onDelete={(id) => apiFetchWithRetry(`/api/coupons/${id}`, { method: 'DELETE' }).then(load)}
      />
    </div>
  );
}
