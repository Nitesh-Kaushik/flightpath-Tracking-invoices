'use client';

/**
 * =============================================================================
 * FILE: SupercoinsTable.tsx
 * TAB:  SuperCoins & Wallet balance
 *
 * WHAT: Displays scraped balance data (read-only — no edit cells).
 *
 * Session column:
 *   "Logged in"     → hasSession true  → included in refresh
 *   "Not logged in" → go to Accounts tab and click Login first
 * =============================================================================
 */
import type { AccountBalance } from './types';

interface Props {
  loading: boolean;
  pageRows: AccountBalance[];
}

export function SupercoinsTable({ loading, pageRows }: Props) {
  return (
    <div className="rounded-xl border border-[var(--border)] overflow-x-auto">
      <table className="w-full text-sm min-w-[720px]">
        <thead className="bg-[var(--surface)] text-slate-500 text-left">
          <tr>
            <th className="p-3">Email</th>
            <th className="p-3">Session</th>
            <th className="p-3">SuperCoins</th>
            <th className="p-3">Wallet (₹)</th>
            <th className="p-3">Last login</th>
            <th className="p-3">Updated</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr><td colSpan={6} className="p-6 text-center text-slate-500">Loading…</td></tr>
          ) : pageRows.length === 0 ? (
            <tr><td colSpan={6} className="p-6 text-center text-slate-500">No accounts — add them on Flipkart Accounts tab</td></tr>
          ) : (
            pageRows.map((row) => (
              <tr key={row.id} className="border-t border-[var(--border)]">
                <td className="p-3">{row.email}</td>
                <td className="p-3">
                  <span className={row.hasSession ? 'text-green-400' : 'text-amber-400'}>
                    {row.hasSession ? 'Logged in' : 'Not logged in'}
                  </span>
                </td>
                <td className="p-3">{row.superCoinBalance ?? '—'}</td>
                <td className="p-3">{row.walletBalance != null ? `₹${row.walletBalance}` : '—'}</td>
                <td className="p-3 text-xs">{row.lastLoginAt ? new Date(row.lastLoginAt).toLocaleString() : '—'}</td>
                <td className="p-3 text-xs">
                  {row.superCoinUpdatedAt ? new Date(row.superCoinUpdatedAt).toLocaleString() : '—'}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
