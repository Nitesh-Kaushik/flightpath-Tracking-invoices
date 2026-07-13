'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';
import { CrudTable } from '@/components/crud/crud-table';
import { ImportExportButtons } from '@/components/crud/import-export';

interface InventoryItem {
  id: string;
  sku: string;
  productName: string;
  purchasedQty: number;
  assignedQty: number;
  returnedQty: number;
  notes?: string;
}

export default function InventoryPage() {
  const [rows, setRows] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    sku: '', productName: '', purchasedQty: 0, assignedQty: 0, returnedQty: 0, notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setRows(await apiFetch<InventoryItem[]>('/api/inventory'));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleImport(data: Record<string, unknown>[]) {
    const rows = data.map((r) => ({
      sku: r.sku,
      productName: r.product_name ?? r.productName,
      purchasedQty: Number(r.purchased_qty ?? r.purchasedQty ?? 0),
      assignedQty: Number(r.assigned_qty ?? r.assignedQty ?? 0),
      returnedQty: Number(r.returned_qty ?? r.returnedQty ?? 0),
      notes: r.notes,
    }));
    await apiFetch('/api/inventory/import', { method: 'POST', body: JSON.stringify(rows) });
    load();
  }

  return (
    <>
      <CrudTable
        title="Inventory Ledger"
        subtitle="Purchased / assigned / returned quantities per SKU"
        loading={loading}
        rows={rows}
        columns={[
          { key: 'sku', label: 'SKU' },
          { key: 'productName', label: 'Product' },
          { key: 'purchasedQty', label: 'Purchased' },
          { key: 'assignedQty', label: 'Assigned' },
          { key: 'returnedQty', label: 'Returned' },
          { key: 'available', label: 'Available', render: (r) => r.purchasedQty - r.assignedQty + r.returnedQty },
          { key: 'notes', label: 'Notes', render: (r) => r.notes ?? '—' },
        ]}
        toolbar={
          <ImportExportButtons exportPath="/api/inventory/export" exportFilename="inventory.xlsx" onImport={handleImport} />
        }
        onCreate={() => setShowModal(true)}
        createLabel="Add SKU"
        onDelete={(id) => apiFetch(`/api/inventory/${id}`, { method: 'DELETE' }).then(load)}
      />

      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <form onSubmit={async (e) => {
            e.preventDefault();
            await apiFetch('/api/inventory', { method: 'POST', body: JSON.stringify(form) });
            setShowModal(false);
            load();
          }} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 w-full max-w-md space-y-3">
            <h3 className="font-semibold">Add inventory SKU</h3>
            {(['sku', 'productName', 'purchasedQty', 'assignedQty', 'returnedQty', 'notes'] as const).map((f) => (
              <input key={f} placeholder={f} type={f.includes('Qty') ? 'number' : 'text'}
                value={String(form[f])} onChange={(e) => setForm({ ...form, [f]: f.includes('Qty') ? Number(e.target.value) : e.target.value })}
                className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm" required={f === 'sku' || f === 'productName'} />
            ))}
            <div className="flex gap-2">
              <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm">Save</button>
              <button type="button" onClick={() => setShowModal(false)} className="flex-1 border rounded-lg py-2 text-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
