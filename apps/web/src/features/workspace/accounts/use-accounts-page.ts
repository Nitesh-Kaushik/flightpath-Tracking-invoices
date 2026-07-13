'use client';

/**
 * =============================================================================
 * FILE: use-accounts-page.ts
 * TAB:  Flipkart Accounts
 * OWNER: Ritik (primary)
 *
 * WHAT: React hook — ALL state and API calls for the Accounts tab.
 *       AccountsPageView.tsx only renders UI; logic lives HERE.
 *
 * API ENDPOINTS USED:
 *   GET  /api/accounts              → load table rows
 *   POST /api/accounts              → create account (modal)
 *   POST /api/accounts/import       → CSV import
 *   POST /api/accounts/login        → Login All / Selected / row button
 *   DELETE /api/accounts/:id        → delete row
 *   GET  /api/accounts/import-template → CSV template download
 *   POST /api/accounts/sync-otp-keys   → pull OTP keys from APK platform
 *
 * TEAM FAQ:
 *   Q: Where do I change login behaviour?
 *   A: UI limits here; Playwright flow in packages/automation/flipkart-account-login.ts
 *
 *   Q: Why max 30 accounts per login?
 *   A: ACCOUNTS_PAGE_SIZE + API LoginAccountsSchema + automation MAX_BATCH_SIZE
 *
 *   Q: After login succeeds, where is session stored?
 *   A: Account.storageState in Postgres (used by SuperCoins tab refresh)
 * =============================================================================
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import { downloadExport } from '@/lib/api';
import { apiFetchWithRetry } from '@/lib/retry-fetch';
import {
  ACCOUNTS_PAGE_SIZE,
  emptyAccountForm,
  type Account,
  type AccountFormState,
  type LoginResult,
} from './types';

export function useAccountsPage() {
  const [rows, setRows] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loggingIn, setLoggingIn] = useState<string | null>(null);
  const [bulkLogging, setBulkLogging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<AccountFormState>(emptyAccountForm());

  const totalPages = Math.max(1, Math.ceil(rows.length / ACCOUNTS_PAGE_SIZE));
  const pageRows = useMemo(
    () => rows.slice(page * ACCOUNTS_PAGE_SIZE, page * ACCOUNTS_PAGE_SIZE + ACCOUNTS_PAGE_SIZE),
    [rows, page],
  );
  const pageIds = useMemo(() => pageRows.map((r) => r.id), [pageRows]);
  const allIds = useMemo(() => rows.map((r) => r.id), [rows]);
  const selectedIds = useMemo(() => Array.from(selected), [selected]);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const selectedOnPageCount = pageIds.filter((id) => selected.has(id)).length;
  const selectedCount = selectedIds.length;

  /** Fetch all accounts on mount and after create/import/login/delete. */
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetchWithRetry<Account[]>('/api/accounts');
      setRows(data);
      setPage((p) => Math.min(p, Math.max(0, Math.ceil(data.length / ACCOUNTS_PAGE_SIZE) - 1)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load accounts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectPage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allPageSelected) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetchWithRetry('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          accountType: form.accountType.trim() || undefined,
          domainEmail: form.domainEmail.trim() || null,
          gmail: form.gmail.trim() || null,
          proxyUrl: form.proxyUrl.trim() || null,
          mobile: form.mobile.trim() || null,
          otpKey: form.otpKey.trim() || null,
        }),
      });
      setShowModal(false);
      setForm(emptyAccountForm());
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Create failed');
    }
  }

  /** Map CSV column names (snake_case from template) to API body fields. */
  async function handleImport(data: Record<string, unknown>[]) {
    setError(null);
    try {
      const mapped = data.map((r) => ({
        email: r.email,
        domainEmail: r.domain_email || undefined,
        gmail: r.gmail || undefined,
        mobile: r.mobile || r.mobile_no || undefined,
        otpKey: r.otp_key || r.otpKey || undefined,
        password: r.password || '',
        accountType: r.account_type ?? r.accountType ?? undefined,
        url: r.url && String(r.url).trim() ? r.url : 'https://www.flipkart.com',
        proxyUrl: r.proxy_url || r.proxyUrl || undefined,
        manualOtp: r.manual_otp === 'True' || r.manual_otp === 'true' || r.manual_otp === true || r.manual_otp === '1',
      }));
      await apiFetchWithRetry('/api/accounts/import', { method: 'POST', body: JSON.stringify(mapped) });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed');
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (result) => {
        try {
          await handleImport(result.data);
        } finally {
          if (fileRef.current) fileRef.current.value = '';
        }
      },
      error: () => setError('Could not parse CSV file'),
    });
  }

  async function downloadTemplate() {
    setError(null);
    try {
      await downloadExport('/api/accounts/import-template', 'flipkart-accounts-template.csv');
    } catch {
      setError('Template download failed');
    }
  }

  async function syncOtpKeys() {
    setError(null);
    try {
      const result = await apiFetchWithRetry<{ updated: number }>('/api/accounts/sync-otp-keys', { method: 'POST' });
      alert(`Synced OTP keys for ${result.updated} account(s)`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'OTP sync failed');
    }
  }

  /** Reload Status / Last Login / balances from server (portal + EXE share same DB). */
  async function refreshStatus() {
    setRefreshing(true);
    setError(null);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }

  /**
   * Start Flipkart login for 1–30 account ids.
   * EXE/VPS: local agent opens Chrome on this PC; PULL-AND-RUN: Chrome on API host.
   * Use Refresh status after 1–2 min for Status / Last Login / SuperCoins.
   */
  async function runLogin(accountIds: string[], label: string) {
    if (accountIds.length === 0) {
      setError('Select at least one account to log in');
      return;
    }
    if (accountIds.length > ACCOUNTS_PAGE_SIZE) {
      setError(`Maximum ${ACCOUNTS_PAGE_SIZE} accounts per login batch`);
      return;
    }

    setError(null);
    const isSingle = accountIds.length === 1;
    if (isSingle) setLoggingIn(accountIds[0]);
    else setBulkLogging(true);

    try {
      const result = await apiFetchWithRetry<{
        message: string;
        started: number;
        mode?: string;
        missing?: number[];
      }>('/api/accounts/login', {
        method: 'POST',
        body: JSON.stringify({ accountIds }),
      });

      alert(
        `${label} started\n\n${result.message}` +
          (result.missing ? `\n\nMissing accounts: ${result.missing.length}` : '') +
          `\n\nChrome does not open inside this browser tab.\n` +
          (result.mode === 'agent'
            ? `Keep FlipkartSuite EXE / local agent running — Chrome opens on your PC.\n`
            : `Chrome opens on the API machine (local PULL-AND-RUN).\n`) +
          `Click Refresh status in 1–2 minutes for Status / Last Login.`,
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Login failed');
    } finally {
      setLoggingIn(null);
      setBulkLogging(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await apiFetchWithRetry(`/api/accounts/${id}`, { method: 'DELETE' });
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    }
  }

  return {
    error,
    loading,
    page,
    setPage,
    totalPages,
    rows,
    pageRows,
    pageIds,
    selected,
    allIds,
    selectedCount,
    allPageSelected,
    selectedOnPageCount,
    loggingIn,
    bulkLogging,
    refreshing,
    showModal,
    setShowModal,
    form,
    setForm,
    fileRef,
    toggleSelect,
    toggleSelectPage,
    handleCreate,
    handleFile,
    downloadTemplate,
    syncOtpKeys,
    refreshStatus,
    runLogin,
    handleDelete,
    loginSelected: () => runLogin(selectedIds, 'Login selected'),
    loginAllOnPage: () => runLogin(pageIds, 'Login all'),
  };
}
