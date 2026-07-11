'use client';

/**
 * =============================================================================
 * FILE: AccountsToolbar.tsx
 * TAB:  Flipkart Accounts
 *
 * BUTTONS:
 *   CSV Template / Import / Export / Sync OTP keys
 *   Login All      → current PAGE only (max 30) — Ritik design
 *   Login Selected → all checked rows across pages
 *
 * Login is async: API returns "started"; Chrome opens on API host sequentially.
 * =============================================================================
 */
import { Upload, Download, LogIn, FileDown } from 'lucide-react';
import { downloadExport } from '@/lib/api';
import type { RefObject } from 'react';

interface Props {
  fileRef: RefObject<HTMLInputElement | null>;
  bulkLogging: boolean;
  allCount: number;
  selectedCount: number;
  onDownloadTemplate: () => void;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSyncOtpKeys: () => void;
  onLoginAll: () => void;
  onLoginSelected: () => void;
}

export function AccountsToolbar({
  fileRef,
  bulkLogging,
  allCount,
  selectedCount,
  onDownloadTemplate,
  onFileChange,
  onSyncOtpKeys,
  onLoginAll,
  onLoginSelected,
}: Props) {
  return (
    <div className="flex flex-wrap gap-2 items-center">
      <button type="button" onClick={onDownloadTemplate}
        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-[var(--border)] hover:bg-white/5">
        <FileDown size={14} />
        CSV Template
      </button>
      {/* Hidden file input — Import CSV button triggers click() */}
      <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={onFileChange} />
      <button type="button" onClick={() => fileRef.current?.click()}
        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-[var(--border)] hover:bg-white/5">
        <Upload size={14} />
        Import CSV
      </button>
      <button type="button" onClick={() => downloadExport('/api/accounts/export', 'accounts.xlsx')}
        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-[var(--border)] hover:bg-white/5">
        <Download size={14} />
        Export Excel
      </button>
      <button type="button" onClick={onSyncOtpKeys}
        className="text-sm px-3 py-1.5 border border-[var(--border)] rounded-lg hover:bg-white/5">
        Sync OTP keys
      </button>
      <span className="w-px h-6 bg-[var(--border)] mx-1" />
      <button type="button" disabled={bulkLogging || allCount === 0} onClick={onLoginAll}
        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50">
        <LogIn size={14} />
        {bulkLogging ? 'Logging in…' : 'Login All'}
      </button>
      <button type="button" disabled={bulkLogging || selectedCount === 0} onClick={onLoginSelected}
        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50">
        <LogIn size={14} />
        Login Selected ({selectedCount})
      </button>
    </div>
  );
}
