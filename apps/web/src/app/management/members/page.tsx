'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/auth-context';
import { CrudTable } from '@/components/crud/crud-table';

const PERM_KEYS = [
  'dashboard', 'members', 'cards', 'giftCards', 'invoices',
  'flipkartAccounts', 'couponsSuperCoins', 'checkout',
  'processingOrders', 'tracking', 'invoiceOrders', 'smsApk',
  'inventory', 'tenants',
] as const;

const MEMBER_PERM_KEYS = PERM_KEYS.filter((k) => k !== 'smsApk' && k !== 'tenants');

interface Member {
  id: string;
  email: string;
  name: string;
  role: 'MEMBER' | 'ADMIN';
  isActive: boolean;
  permissions: Record<string, boolean> | null;
}

export default function MembersPage() {
  const { isSuperAdmin, canDeleteMembers } = useAuth();
  const [rows, setRows] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ email: '', name: '', password: '', role: 'MEMBER' as 'MEMBER' | 'ADMIN' });
  const [editingPerms, setEditingPerms] = useState<string | null>(null);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [editForm, setEditForm] = useState({ name: '', email: '', password: '' });
  const [perms, setPerms] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setRows(await apiFetch<Member[]>('/api/members'));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function createMember(e: React.FormEvent) {
    e.preventDefault();
    const body =
      form.role === 'ADMIN'
        ? { ...form, permissions: {} }
        : { ...form, permissions: perms };
    await apiFetch('/api/members', { method: 'POST', body: JSON.stringify(body) });
    setShowModal(false);
    setForm({ email: '', name: '', password: '', role: 'MEMBER' });
    load();
  }

  async function savePerms(userId: string) {
    await apiFetch(`/api/members/${userId}/permissions`, { method: 'PATCH', body: JSON.stringify(perms) });
    setEditingPerms(null);
    load();
  }

  async function saveMember(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMember) return;
    const body: Record<string, string> = {};
    if (editForm.name) body.name = editForm.name;
    if (editForm.email) body.email = editForm.email;
    if (editForm.password) body.password = editForm.password;
    await apiFetch(`/api/members/${editingMember.id}`, { method: 'PATCH', body: JSON.stringify(body) });
    setEditingMember(null);
    load();
  }

  const permKeys = isSuperAdmin ? PERM_KEYS : MEMBER_PERM_KEYS;

  return (
    <>
      <CrudTable
        title="Members"
        subtitle="RBAC — members see only their data; admins see all"
        loading={loading}
        rows={rows}
        columns={[
          { key: 'name', label: 'Name' },
          { key: 'email', label: 'Email' },
          { key: 'role', label: 'Role', render: (r) => (
            <span className={r.role === 'ADMIN' ? 'text-amber-400' : 'text-slate-700'}>{r.role}</span>
          )},
          { key: 'isActive', label: 'Status', render: (r) => (
            <button type="button" onClick={() => apiFetch(`/api/members/${r.id}/toggle`, { method: 'PATCH' }).then(load)}
              className={r.isActive ? 'text-green-400' : 'text-red-400'}>
              {r.isActive ? 'Active' : 'Disabled'}
            </button>
          )},
          { key: 'edit', label: 'Profile', render: (r) => (
            <button type="button" onClick={() => {
              setEditingMember(r);
              setEditForm({ name: r.name, email: r.email, password: '' });
            }}
              className="text-blue-400 text-xs hover:underline">Edit</button>
          )},
          { key: 'permissions', label: 'Access', render: (r) => (
            r.role === 'ADMIN' ? (
              <span className="text-xs text-slate-500">All modules</span>
            ) : (
              <button type="button" onClick={() => { setEditingPerms(r.id); setPerms(r.permissions ?? {}); }}
                className="text-blue-400 text-xs hover:underline">Edit Permissions</button>
            )
          )},
        ]}
        onCreate={() => { setShowModal(true); setPerms({ dashboard: true, flipkartAccounts: true }); }}
        createLabel="New Member"
        onDelete={canDeleteMembers ? (id) => apiFetch(`/api/members/${id}`, { method: 'DELETE' }).then(load) : undefined}
      />

      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <form onSubmit={createMember} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 w-full max-w-md space-y-3 max-h-[90vh] overflow-y-auto">
            <h3 className="font-semibold">New Member</h3>
            <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" required />
            <input placeholder="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" required />
            <input placeholder="Password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" required />
            {isSuperAdmin && (
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as 'MEMBER' | 'ADMIN' })}
                className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm">
                <option value="MEMBER">Standard Member</option>
                <option value="ADMIN">Admin (all modules, manage members)</option>
              </select>
            )}
            {form.role === 'MEMBER' && (
              <div className="grid grid-cols-2 gap-2">
                {permKeys.map((k) => (
                  <label key={k} className="flex items-center gap-1.5 text-xs">
                    <input type="checkbox" checked={perms[k] ?? false} onChange={(e) => setPerms({ ...perms, [k]: e.target.checked })} />
                    {k}
                  </label>
                ))}
              </div>
            )}
            {form.role === 'ADMIN' && (
              <p className="text-xs text-slate-500">Admins get all workspace modules and can add/edit members. Super-admin controls delete and SMS OTP platform.</p>
            )}
            <div className="flex gap-2">
              <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm">Create</button>
              <button type="button" onClick={() => setShowModal(false)} className="flex-1 border rounded-lg py-2 text-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {editingMember && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <form onSubmit={saveMember} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 w-full max-w-md space-y-3">
            <h3 className="font-semibold">Edit Member</h3>
            <input placeholder="Name" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" required />
            <input placeholder="Email" type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" required />
            <input placeholder="New password (optional)" type="password" value={editForm.password} onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm">Save</button>
              <button type="button" onClick={() => setEditingMember(null)} className="flex-1 border rounded-lg py-2 text-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {editingPerms && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 w-full max-w-md space-y-3">
            <h3 className="font-semibold">Edit Permissions</h3>
            <div className="grid grid-cols-2 gap-2">
              {MEMBER_PERM_KEYS.map((k) => (
                <label key={k} className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" checked={perms[k] ?? false} onChange={(e) => setPerms({ ...perms, [k]: e.target.checked })} />
                  {k}
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => savePerms(editingPerms)} className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm">Save</button>
              <button type="button" onClick={() => setEditingPerms(null)} className="flex-1 border rounded-lg py-2 text-sm">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
