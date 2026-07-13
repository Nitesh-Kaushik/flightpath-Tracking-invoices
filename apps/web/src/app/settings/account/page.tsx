'use client';

import { useState } from 'react';
import { useAuth } from '@/context/auth-context';

export default function AccountSettingsPage() {
  const { user, updateCredentials, isAdmin } = useAuth();
  const [form, setForm] = useState({
    name: user?.name ?? '',
    newEmail: user?.email ?? '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');

    if (form.newPassword && form.newPassword !== form.confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    setSaving(true);
    try {
      const payload: {
        currentPassword: string;
        newEmail?: string;
        newPassword?: string;
        name?: string;
      } = { currentPassword: form.currentPassword };

      if (form.name.trim() && form.name !== user?.name) payload.name = form.name.trim();
      if (form.newEmail.trim() && form.newEmail !== user?.email) payload.newEmail = form.newEmail.trim();
      if (form.newPassword) payload.newPassword = form.newPassword;

      await updateCredentials(payload);
      setMessage('Login details updated successfully.');
      setForm((f) => ({ ...f, currentPassword: '', newPassword: '', confirmPassword: '' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-lg space-y-6">
      <header>
        <h2 className="text-2xl font-semibold">Account Settings</h2>
        <p className="text-slate-500 text-sm mt-1">
          Change your login email and password. {isAdmin ? 'Applies to your admin session across the suite.' : ''}
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="text-sm text-slate-500">
          Role: <span className="text-slate-800">{user?.role}</span>
        </div>

        {message && <p className="text-sm text-green-400 bg-green-500/10 rounded-lg p-2">{message}</p>}
        {error && <p className="text-sm text-red-400 bg-red-500/10 rounded-lg p-2">{error}</p>}

        <label className="block space-y-1">
          <span className="text-sm text-slate-500">Display name</span>
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm text-slate-500">Login email</span>
          <input
            type="email"
            value={form.newEmail}
            onChange={(e) => setForm({ ...form, newEmail: e.target.value })}
            className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
            required
          />
        </label>

        <hr className="border-[var(--border)]" />

        <label className="block space-y-1">
          <span className="text-sm text-slate-500">Current password (required)</span>
          <input
            type="password"
            value={form.currentPassword}
            onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
            className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
            required
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm text-slate-500">New password (optional, min 8 chars)</span>
          <input
            type="password"
            value={form.newPassword}
            onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
            className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
            minLength={8}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm text-slate-500">Confirm new password</span>
          <input
            type="password"
            value={form.confirmPassword}
            onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
            className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
          />
        </label>

        {user?.role === 'SUPER_ADMIN' && (
          <p className="text-xs text-slate-500">
            After changing the super-admin email or password, update VPS <code className="text-slate-500">SEED_ADMIN_*</code> only if you use{' '}
            <code className="text-slate-500">SEED_ADMIN_FORCE_SYNC=true</code> on deploy.
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 rounded-lg py-2.5 text-sm font-medium"
        >
          {saving ? 'Saving…' : 'Save login details'}
        </button>
      </form>
    </div>
  );
}
