'use client';

/**
 * =============================================================================
 * FILE: AccountCreateModal.tsx
 * TAB:  Flipkart Accounts
 *
 * Email = Flipkart login (Gmail / Domain / Rediff). Type classifies it.
 * domainEmail + gmail helpers are only for Gmail Redirect (optional).
 * =============================================================================
 */
import type { AccountFormState } from './types';
import { ACCOUNT_TYPE_OPTIONS } from './types';

interface Props {
  form: AccountFormState;
  onChange: (form: AccountFormState) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export function AccountCreateModal({ form, onChange, onSubmit, onClose }: Props) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <form onSubmit={onSubmit} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 w-full max-w-md space-y-3 max-h-[90vh] overflow-y-auto">
        <h3 className="font-semibold text-lg">New Account</h3>
        <input
          placeholder="Email (Flipkart login — gmail / domain / rediff)"
          value={form.email}
          onChange={(e) => onChange({ ...form, email: e.target.value })}
          className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={form.password}
          onChange={(e) => onChange({ ...form, password: e.target.value })}
          className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
          required={!form.manualOtp}
        />
        <select
          value={form.accountType}
          onChange={(e) => onChange({ ...form, accountType: e.target.value })}
          className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
        >
          {ACCOUNT_TYPE_OPTIONS.map((opt) => (
            <option key={opt.label} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <p className="text-xs text-slate-500">
          Gmail Redirect only: optional helpers below (domain login + Gmail OTP mailbox).
        </p>
        <input
          placeholder="Domain email helper (Gmail Redirect only)"
          value={form.domainEmail}
          onChange={(e) => onChange({ ...form, domainEmail: e.target.value })}
          className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
        />
        <input
          placeholder="Gmail helper (Gmail Redirect OTP mailbox only)"
          value={form.gmail}
          onChange={(e) => onChange({ ...form, gmail: e.target.value })}
          className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
        />
        <input
          placeholder="URL"
          value={form.url}
          onChange={(e) => onChange({ ...form, url: e.target.value })}
          className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
        />
        <input
          placeholder="Proxy URL (optional)"
          value={form.proxyUrl}
          onChange={(e) => onChange({ ...form, proxyUrl: e.target.value })}
          className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
        />
        <input
          placeholder="Mobile"
          value={form.mobile}
          onChange={(e) => onChange({ ...form, mobile: e.target.value })}
          className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
        />
        <input
          placeholder="OTP Key"
          value={form.otpKey}
          onChange={(e) => onChange({ ...form, otpKey: e.target.value })}
          className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.manualOtp} onChange={(e) => onChange({ ...form, manualOtp: e.target.checked })} />
          Manual OTP (skip APK — you type OTP in the browser window)
        </label>
        <div className="flex gap-2 pt-2">
          <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm">Create</button>
          <button type="button" onClick={onClose} className="flex-1 border border-[var(--border)] rounded-lg py-2 text-sm">Cancel</button>
        </div>
      </form>
    </div>
  );
}
