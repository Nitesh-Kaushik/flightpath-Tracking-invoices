'use client';

/**
 * =============================================================================
 * FILE: AccountCreateModal.tsx
 * TAB:  Flipkart Accounts
 *
 * WHAT: Popup form for adding ONE account manually (alternative to CSV import).
 *       Submits to POST /api/accounts via use-accounts-page.handleCreate.
 *
 * FIELDS:
 *   email, password (required)
 *   domainEmail, gmail, url, proxyUrl, mobile, otpKey (optional)
 *   accountType: Gmail | Gmail Redirect | Domain Main
 *   manualOtp: if checked, Playwright waits for human OTP instead of APK
 *
 * TEAM: To add a field, update types.ts AccountFormState + API AccountSchema + this form.
 * =============================================================================
 */
import type { AccountFormState } from './types';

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
        {(['email', 'password', 'domainEmail', 'gmail', 'url', 'proxyUrl', 'mobile', 'otpKey'] as const).map((f) => (
          <input key={f} placeholder={
            f === 'domainEmail' ? 'Domain email (optional)' :
            f === 'gmail' ? 'Gmail (optional)' :
            f === 'proxyUrl' ? 'Proxy URL (optional)' : f
          } value={form[f]} onChange={(e) => onChange({ ...form, [f]: e.target.value })}
            className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" required={f === 'email' || f === 'password'} />
        ))}
        <select value={form.accountType} onChange={(e) => onChange({ ...form, accountType: e.target.value })}
          className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm">
          <option value="Gmail">Gmail</option>
          <option value="Gmail Redirect">Gmail Redirect</option>
          <option value="Domain Main">Domain Main</option>
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.manualOtp} onChange={(e) => onChange({ ...form, manualOtp: e.target.checked })} />
          Manual OTP (skip APK — you type OTP in the browser window)
        </label>
        <div className="flex gap-2 pt-2">
          <button type="submit" className="flex-1 bg-blue-600 rounded-lg py-2 text-sm">Create</button>
          <button type="button" onClick={onClose} className="flex-1 border border-[var(--border)] rounded-lg py-2 text-sm">Cancel</button>
        </div>
      </form>
    </div>
  );
}
