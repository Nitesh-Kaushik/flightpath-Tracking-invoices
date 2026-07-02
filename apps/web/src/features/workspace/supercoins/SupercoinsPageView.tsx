'use client';

/**
 * =============================================================================
 * FILE: SupercoinsPageView.tsx
 * TAB:  SuperCoins & Wallet balance  |  Route: /workspace/supercoins
 *
 * WHAT: Read-only balance view + "Refresh balances" for current page.
 *       Backend: apps/api/src/modules/accounts/ (listBalances, refreshAccountBalances)
 *
 * TEAM: See TEAM_GUIDE.md section 3 — login on Accounts tab BEFORE refreshing here.
 * =============================================================================
 */
import { SupercoinsTable } from './SupercoinsTable';
import { useSupercoinsPage } from './use-supercoins-page';

export function SupercoinsPageView() {
  const s = useSupercoinsPage();

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold">SuperCoins &amp; Wallet balance</h2>
          <p className="text-gray-500 text-sm mt-1">
            Balances from Flipkart Accounts logged-in sessions. Log in on the Accounts tab first, then refresh here.
          </p>
        </div>
        <button
          type="button"
          disabled={s.refreshing || s.loggedInOnPage.length === 0}
          onClick={() => s.refreshBalances(s.loggedInOnPage.map((r) => r.id))}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50"
        >
          <span className={s.refreshing ? 'animate-spin inline-block' : ''}>↻</span>
          {s.refreshing ? 'Refreshing…' : 'Refresh balances (this page)'}
        </button>
      </header>

      {s.error && (
        <div className="text-sm text-red-400 border border-red-900/50 bg-red-950/30 rounded-lg px-3 py-2">
          {s.error}
        </div>
      )}

      <SupercoinsTable loading={s.loading} pageRows={s.pageRows} />

      <div className="flex items-center justify-between text-sm text-gray-400">
        <span>Page {s.page + 1} of {s.totalPages} · {s.rows.length} account{s.rows.length === 1 ? '' : 's'}</span>
        <div className="flex gap-2">
          <button type="button" disabled={s.page === 0} onClick={() => s.setPage((p) => p - 1)}
            className="px-2 py-1 border border-[var(--border)] rounded disabled:opacity-40">Prev</button>
          <button type="button" disabled={s.page >= s.totalPages - 1} onClick={() => s.setPage((p) => p + 1)}
            className="px-2 py-1 border border-[var(--border)] rounded disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  );
}
