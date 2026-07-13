'use client';

/**
 * =============================================================================
 * FILE: AccountsTable.tsx
 * TAB:  Flipkart Accounts
 *
 * WHAT: Data table for one page of accounts (max 30 rows).
 *
 * COLUMNS:
 *   Checkbox     → select for "Login Selected"
 *   Email, Domain, Gmail, Mobile, OTP Key, Type, Status, OTP Mode, Last Login
 *   Actions      → per-row Login button + delete
 *
 * TEAM FAQ:
 *   Q: Login button does nothing / spins forever?
 *   A: Check API is running on :4000 and Chrome is installed on that machine.
 *
 *   Q: Add a new column?
 *   A: Add field to types.ts Account, ensure API returns it, add <th>/<td> here.
 * =============================================================================
 */
import { Trash2 } from 'lucide-react';
import { formatAccountType, type Account } from './types';

interface Props {
  loading: boolean;
  pageRows: Account[];
  selected: Set<string>;
  allPageSelected: boolean;
  loggingIn: string | null;
  bulkLogging: boolean;
  onToggleSelect: (id: string) => void;
  onToggleSelectPage: () => void;
  onLogin: (id: string) => void;
  onDelete: (id: string) => void;
}

export function AccountsTable({
  loading,
  pageRows,
  selected,
  allPageSelected,
  loggingIn,
  bulkLogging,
  onToggleSelect,
  onToggleSelectPage,
  onLogin,
  onDelete,
}: Props) {
  return (
    <div className="rounded-xl border border-[var(--border)] overflow-x-auto">
      <table className="w-full text-sm min-w-[900px]">
        <thead className="bg-[var(--surface)] text-slate-500 text-left">
          <tr>
            <th className="p-3 w-10">
              <input type="checkbox" checked={allPageSelected} onChange={onToggleSelectPage}
                title="Select all on this page" />
            </th>
            <th className="p-3">Email</th>
            <th className="p-3">Domain Email</th>
            <th className="p-3">Gmail</th>
            <th className="p-3">Mobile</th>
            <th className="p-3">OTP Key</th>
            <th className="p-3">Type</th>
            <th className="p-3">Status</th>
            <th className="p-3">OTP Mode</th>
            <th className="p-3">Last Login</th>
            <th className="p-3 w-28">Actions</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr><td colSpan={11} className="p-6 text-center text-slate-500">Loading…</td></tr>
          ) : pageRows.length === 0 ? (
            <tr><td colSpan={11} className="p-6 text-center text-slate-500">No accounts — import CSV or create one</td></tr>
          ) : (
            pageRows.map((row) => (
              <tr key={row.id} className="border-t border-[var(--border)]">
                <td className="p-3">
                  <input type="checkbox" checked={selected.has(row.id)} onChange={() => onToggleSelect(row.id)} />
                </td>
                <td className="p-3">{row.email}</td>
                <td className="p-3">{row.domainEmail ?? '—'}</td>
                <td className="p-3">{row.gmail ?? '—'}</td>
                <td className="p-3">{row.mobile ?? '—'}</td>
                <td className="p-3 font-mono text-xs">{row.otpKey ?? '—'}</td>
                <td className="p-3">{formatAccountType(row.accountType)}</td>
                <td className="p-3">
                  <span className={row.status === 'Active' ? 'text-green-400' : 'text-red-400'}>{row.status}</span>
                </td>
                <td className="p-3">{row.manualOtp ? 'Manual' : 'APK'}</td>
                <td className="p-3 text-xs">{row.lastLoginAt ? new Date(row.lastLoginAt).toLocaleString() : '—'}</td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    {/* Disabled while this row or a bulk login is in progress */}
                    <button type="button" disabled={loggingIn === row.id || bulkLogging}
                      onClick={() => onLogin(row.id)}
                      className="text-xs px-2 py-1 rounded border border-emerald-600 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">
                      {loggingIn === row.id ? '…' : 'Login'}
                    </button>
                    <button type="button" onClick={() => onDelete(row.id)}
                      className="text-red-600 hover:text-red-800">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
