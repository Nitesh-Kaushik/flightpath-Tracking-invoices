'use client';

/**
 * =============================================================================
 * FILE: AccountsPageView.tsx
 * TAB:  Flipkart Accounts
 *
 * WHAT: Main page layout — header, toolbar, table, pagination, create modal.
 *       Does NOT contain business logic — uses useAccountsPage() hook.
 *
 * STRUCTURE:
 *   header          → title + "New Account" button
 *   AccountsToolbar → CSV, Login All/Selected
 *   AccountsTable   → checkboxes + per-row Login
 *   pagination      → 30 rows per page (ACCOUNTS_PAGE_SIZE)
 *   AccountCreateModal → shown when showModal is true
 *
 * TEAM: Edit styling/layout here. Edit API calls in use-accounts-page.ts.
 * =============================================================================
 */
import { Plus, ChevronLeft, ChevronRight } from 'lucide-react';
import { ACCOUNTS_PAGE_SIZE } from './types';
import { useAccountsPage } from './use-accounts-page';
import { AccountsToolbar } from './AccountsToolbar';
import { AccountsTable } from './AccountsTable';
import { AccountCreateModal } from './AccountCreateModal';

export function AccountsPageView() {
  const s = useAccountsPage();

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold">Flipkart Accounts</h2>
          <p className="text-slate-500 text-sm mt-1">
            Manage login identities (max {ACCOUNTS_PAGE_SIZE} per page). EXE/portal: Chrome opens on your PC via local agent;
            local PULL-AND-RUN: Chrome on this machine. Use Refresh status after login for Status / Last Login.
          </p>
        </div>
        <button type="button" onClick={() => s.setShowModal(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-blue-600 hover:bg-blue-500 text-white">
          <Plus size={14} />
          New Account
        </button>
      </header>

      {s.error && (
        <div className="text-sm text-red-700 border border-red-200 bg-red-50 rounded-lg px-3 py-2">
          {s.error}
        </div>
      )}

      <AccountsToolbar
        fileRef={s.fileRef}
        bulkLogging={s.bulkLogging}
        refreshing={s.refreshing}
        allCount={s.rows.length}
        selectedCount={s.selectedCount}
        onDownloadTemplate={s.downloadTemplate}
        onFileChange={s.handleFile}
        onSyncOtpKeys={s.syncOtpKeys}
        onRefreshStatus={s.refreshStatus}
        onLoginAll={s.loginAllOnPage}
        onLoginSelected={s.loginSelected}
      />

      <AccountsTable
        loading={s.loading}
        pageRows={s.pageRows}
        selected={s.selected}
        allPageSelected={s.allPageSelected}
        loggingIn={s.loggingIn}
        bulkLogging={s.bulkLogging}
        onToggleSelect={s.toggleSelect}
        onToggleSelectPage={s.toggleSelectPage}
        onLogin={(id) => s.runLogin([id], 'Login')}
        onDelete={s.handleDelete}
      />

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>
          Page {s.page + 1} of {s.totalPages} · {s.rows.length} account{s.rows.length === 1 ? '' : 's'}
        </span>
        <div className="flex gap-2">
          <button type="button" disabled={s.page === 0} onClick={() => s.setPage((p) => p - 1)}
            className="flex items-center gap-1 px-2 py-1 border border-[var(--border)] rounded disabled:opacity-40">
            <ChevronLeft size={14} /> Prev
          </button>
          <button type="button" disabled={s.page >= s.totalPages - 1} onClick={() => s.setPage((p) => p + 1)}
            className="flex items-center gap-1 px-2 py-1 border border-[var(--border)] rounded disabled:opacity-40">
            Next <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {s.showModal && (
        <AccountCreateModal
          form={s.form}
          onChange={s.setForm}
          onSubmit={s.handleCreate}
          onClose={() => s.setShowModal(false)}
        />
      )}
    </div>
  );
}
