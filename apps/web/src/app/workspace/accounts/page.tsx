'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';
import { CrudTable } from '@/components/crud/crud-table';
import { ImportExportButtons } from '@/components/crud/import-export';

interface Account {
  id: string;
  email: string;
  domainEmail?: string;
  gmail?: string;
  mobile?: string;
  otpKey?: string;
  url?: string;
  proxyUrl?: string;
  superCoinBalance?: number;
  superCoinUpdatedAt?: string;
  accountType: string;
  status: string;
  manualOtp: boolean;
  lastLoginAt?: string;
}

export default function AccountsPage() {
  const [rows, setRows] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    email: '', password: '', domainEmail: '', gmail: '', accountType: 'Gmail',
    url: 'https://www.flipkart.com', proxyUrl: '', manualOtp: false,
    mobile: '', otpKey: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setRows(await apiFetch<Account[]>('/api/accounts'));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/accounts', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        domainEmail: form.domainEmail.trim() || null,
        gmail: form.gmail.trim() || null,
        proxyUrl: form.proxyUrl.trim() || null,
        mobile: form.mobile.trim() || null,
        otpKey: form.otpKey.trim() || null,
      }),
    });
    setShowModal(false);
    load();
  }

  async function handleImport(data: Record<string, unknown>[]) {
    const rows = data.map((r) => ({
      email: r.email,
      domainEmail: r.domain_email || undefined,
      gmail: r.gmail || undefined,
      mobile: r.mobile || r.mobile_no || undefined,
      otpKey: r.otp_key || r.otpKey || undefined,
      password: r.password || '',
      accountType: r.account_type ?? r.accountType ?? 'gmail',
      url: r.url && String(r.url).trim() ? r.url : 'https://www.flipkart.com',
      proxyUrl: r.proxy_url || r.proxyUrl || undefined,
      superCoinBalance: r.super_coin_balance != null && r.super_coin_balance !== ''
        ? Number(r.super_coin_balance) : undefined,
      manualOtp: r.manual_otp === 'True' || r.manual_otp === 'true' || r.manual_otp === true || r.manual_otp === '1',
    }));
    await apiFetch('/api/accounts/import', { method: 'POST', body: JSON.stringify(rows) });
    load();
  }

  async function syncOtpKeys() {
    const result = await apiFetch<{ updated: number }>('/api/accounts/sync-otp-keys', { method: 'POST' });
    alert(`Synced OTP keys for ${result.updated} account(s)`);
    load();
  }

  return (
    <>
      <CrudTable
        title="Flipkart Accounts"
        subtitle="Manage login identities and OTP routing"
        loading={loading}
        rows={rows}
        columns={[
          { key: 'email', label: 'Email' },
          { key: 'domainEmail', label: 'Domain Email', render: (r) => r.domainEmail ?? '—' },
          { key: 'gmail', label: 'Gmail', render: (r) => r.gmail ?? '—' },
          { key: 'mobile', label: 'Mobile', render: (r) => r.mobile ?? '—' },
          { key: 'otpKey', label: 'OTP Key', render: (r) => (
            <span className="font-mono text-xs">{r.otpKey ?? '—'}</span>
          )},
          { key: 'url', label: 'URL', render: (r) => (
            <span className="text-xs truncate max-w-[120px] inline-block">{r.url ?? '—'}</span>
          )},
          { key: 'proxyUrl', label: 'Proxy', render: (r) => (
            <span className="text-xs truncate max-w-[100px] inline-block">{r.proxyUrl ?? '—'}</span>
          )},
          { key: 'superCoinBalance', label: 'SuperCoins', render: (r) => r.superCoinBalance ?? 0 },
          { key: 'accountType', label: 'Type' },
          { key: 'status', label: 'Status', render: (r) => (
            <span className={r.status === 'Active' ? 'text-green-400' : 'text-red-400'}>{r.status}</span>
          )},
          { key: 'manualOtp', label: 'OTP Mode', render: (r) => r.manualOtp ? 'Manual' : 'APK' },
          { key: 'lastLoginAt', label: 'Last Login', render: (r) => r.lastLoginAt ? new Date(r.lastLoginAt).toLocaleString() : '—' },
        ]}
        toolbar={
          <div className="flex flex-wrap gap-2 items-center">
            <ImportExportButtons
              exportPath="/api/accounts/export"
              exportFilename="accounts.xlsx"
              onImport={handleImport}
            />
            <button type="button" onClick={syncOtpKeys}
              className="text-sm px-3 py-1.5 border border-[var(--border)] rounded-lg hover:bg-white/5">
              Sync OTP keys
            </button>
          </div>
        }
        onCreate={() => setShowModal(true)}
        createLabel="New Account"
        onDelete={(id) => apiFetch(`/api/accounts/${id}`, { method: 'DELETE' }).then(load)}
      />

      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <form onSubmit={handleCreate} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 w-full max-w-md space-y-3 max-h-[90vh] overflow-y-auto">
            <h3 className="font-semibold text-lg">New Account</h3>
            {(['email', 'password', 'domainEmail', 'gmail', 'url', 'proxyUrl', 'mobile', 'otpKey'] as const).map((f) => (
              <input key={f} placeholder={
                f === 'domainEmail' ? 'Domain email (optional)' :
                f === 'gmail' ? 'Gmail (optional)' :
                f === 'proxyUrl' ? 'Proxy URL (optional)' : f
              } value={form[f]} onChange={(e) => setForm({ ...form, [f]: e.target.value })}
                className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" required={f === 'email' || f === 'password'} />
            ))}
            <select value={form.accountType} onChange={(e) => setForm({ ...form, accountType: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm">
              <option value="Gmail">Gmail</option>
              <option value="Gmail Redirect">Gmail Redirect</option>
              <option value="Domain Main">Domain Main</option>
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.manualOtp} onChange={(e) => setForm({ ...form, manualOtp: e.target.checked })} />
              Manual OTP (skip APK)
            </label>
            <div className="flex gap-2 pt-2">
              <button type="submit" className="flex-1 bg-blue-600 rounded-lg py-2 text-sm">Create</button>
              <button type="button" onClick={() => setShowModal(false)} className="flex-1 border border-[var(--border)] rounded-lg py-2 text-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
