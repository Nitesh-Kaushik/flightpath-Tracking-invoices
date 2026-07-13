'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/auth-context';
import { CrudTable } from '@/components/crud/crud-table';

interface Tenant {
  id: string;
  name: string;
  code: string;
  billingEmail?: string;
  isActive: boolean;
  subscriptionMonths: number;
  subscriptionStartsAt: string;
  subscriptionEndsAt: string;
  subscriptionActive: boolean;
  subscriptionDaysRemaining: number;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString();
}

export default function TenantsPage() {
  const { isSuperAdmin } = useAuth();
  const [rows, setRows] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: '', code: '', billingEmail: '', subscriptionMonths: 12 });

  const load = useCallback(async () => {
    setLoading(true);
    setRows(await apiFetch<Tenant[]>('/api/tenants'));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function renewTenant(id: string) {
    const months = Number(prompt('Renew subscription for how many months?', '12'));
    if (!months || months < 1) return;
    await apiFetch(`/api/tenants/${id}/renew`, {
      method: 'POST',
      body: JSON.stringify({ subscriptionMonths: months }),
    });
    load();
  }

  return (
    <>
      <CrudTable
        title="Tenants"
        subtitle="Organizations with subscription-based active period (super-admin)"
        loading={loading}
        rows={rows}
        columns={[
          { key: 'name', label: 'Name' },
          { key: 'code', label: 'Code' },
          { key: 'subscriptionMonths', label: 'Months' },
          {
            key: 'subscriptionEndsAt',
            label: 'Expires',
            render: (r) => formatDate(r.subscriptionEndsAt),
          },
          {
            key: 'subscriptionDaysRemaining',
            label: 'Days left',
            render: (r) => (r.subscriptionActive ? String(r.subscriptionDaysRemaining) : '—'),
          },
          { key: 'billingEmail', label: 'Billing Email', render: (r) => r.billingEmail ?? '—' },
          {
            key: 'subscriptionActive',
            label: 'Subscription',
            render: (r) => (
              <span className={r.subscriptionActive ? 'text-green-400' : 'text-red-400'}>
                {r.subscriptionActive ? 'Active' : 'Expired'}
              </span>
            ),
          },
          {
            key: 'renew',
            label: '',
            render: (r) =>
              isSuperAdmin ? (
                <button
                  type="button"
                  onClick={() => renewTenant(r.id)}
                  className="text-xs text-blue-400 hover:underline"
                >
                  Renew
                </button>
              ) : null,
          },
        ]}
        onCreate={isSuperAdmin ? () => setShowModal(true) : undefined}
        createLabel="New Tenant"
        onDelete={isSuperAdmin ? (id) => apiFetch(`/api/tenants/${id}`, { method: 'DELETE' }).then(load) : undefined}
      />

      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiFetch('/api/tenants', { method: 'POST', body: JSON.stringify(form) });
              setShowModal(false);
              load();
            }}
            className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 w-full max-w-md space-y-3"
          >
            <h3 className="font-semibold">New Tenant</h3>
            <input
              placeholder="Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Code (lowercase, e.g. acme-corp)"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Subscription months"
              type="number"
              min={1}
              max={120}
              value={form.subscriptionMonths}
              onChange={(e) => setForm({ ...form, subscriptionMonths: Number(e.target.value) })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Billing email (optional)"
              type="email"
              value={form.billingEmail}
              onChange={(e) => setForm({ ...form, billingEmail: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
            />
            <p className="text-xs text-slate-500">
              Subscription starts today and ends after {form.subscriptionMonths} month(s).
            </p>
            <div className="flex gap-2">
              <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm">
                Create
              </button>
              <button type="button" onClick={() => setShowModal(false)} className="flex-1 border rounded-lg py-2 text-sm">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
