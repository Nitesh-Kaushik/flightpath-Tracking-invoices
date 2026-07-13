'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';
import { CrudTable } from '@/components/crud/crud-table';
import { ImportExportButtons } from '@/components/crud/import-export';

interface Card {
  id: string;
  bank: string;
  cardName: string;
  cardType: string;
  cardNo: string;
  mobileNo?: string;
  corpId?: string;
  employeeId?: string;
}

export default function CardsPage() {
  const [rows, setRows] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    bank: '', cardName: '', cardType: 'Debit', cardNo: '', validThru: '', cvv: '',
    cardPassword: '', mobileNo: '', corpId: '', employeeId: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setRows(await apiFetch<Card[]>('/api/cards'));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleImport(data: Record<string, unknown>[]) {
    const rows = data.map((r) => ({
      bank: r.bank,
      cardName: r.card_name ?? r.cardName,
      cardType: r.card_type ?? r.cardType,
      cardNo: r.card_no ?? r.cardNo,
      validThru: r.valid_thru ?? r.validThru,
      cvv: r.cvv,
      cardPassword: r.card_password ?? r.cardPassword,
      mobileNo: r.mobile_no ?? r.mobileNo,
      corpId: r.corp_id ?? r.corpId,
      employeeId: r.employee_id ?? r.employeeId,
    }));
    await apiFetch('/api/cards/import', { method: 'POST', body: JSON.stringify(rows) });
    load();
  }

  const fields: { key: keyof typeof form; label: string; required?: boolean }[] = [
    { key: 'bank', label: 'Bank', required: true },
    { key: 'cardName', label: 'Card name', required: true },
    { key: 'cardType', label: 'Card type', required: true },
    { key: 'cardNo', label: 'Card number', required: true },
    { key: 'validThru', label: 'Valid thru (MM/YY)', required: true },
    { key: 'cvv', label: 'CVV', required: true },
    { key: 'cardPassword', label: 'Card password (optional)' },
    { key: 'mobileNo', label: 'Mobile no' },
    { key: 'corpId', label: 'Corp ID' },
    { key: 'employeeId', label: 'Employee ID' },
  ];


  const banks = [
  'HDFC Bank',
  'ICICI Bank',
  'State Bank of India',
  'Axis Bank',
  'Punjab National Bank',
  'Kotak Mahindra Bank',
  'Bank of Baroda',
  'Canara Bank',
  'Union Bank',
  'IndusInd Bank',
];

  return (
    <>
      <CrudTable
        title="Credit / Debit Cards"
        subtitle="AES-256 encrypted at rest"
        loading={loading}
        rows={rows}
        columns={[
          { key: 'bank', label: 'Bank' },
          { key: 'cardName', label: 'Card Name' },
          { key: 'cardType', label: 'Type' },
          { key: 'cardNo', label: 'Card No' },
          { key: 'mobileNo', label: 'Mobile' },
          { key: 'corpId', label: 'Corp ID', render: (r) => r.corpId ?? '—' },
          { key: 'employeeId', label: 'Employee ID', render: (r) => r.employeeId ?? '—' },
        ]}
        toolbar={<ImportExportButtons exportPath="/api/cards/export" exportFilename="cards.xlsx" onImport={handleImport} />}
        onCreate={() => setShowModal(true)}
        createLabel="Add Card"
        onDelete={(id) => apiFetch(`/api/cards/${id}`, { method: 'DELETE' }).then(load)}
      />

      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <form onSubmit={async (e) => {
            e.preventDefault();
            await apiFetch('/api/cards', { method: 'POST', body: JSON.stringify(form) });
            setShowModal(false);
            load();
          }} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 w-full max-w-md space-y-3 max-h-[90vh] overflow-y-auto">
            <h3 className="font-semibold">Add Card</h3>
          {fields.map(({ key, label, required }) => {
  if (key === 'bank') {
    return (
      <select
        key={key}
        value={form.bank}
        onChange={(e) =>
          setForm({
            ...form,
            bank: e.target.value,
          })
        }
        className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
        required
      >
        <option value="">Select Bank</option>

        {banks.map((bank) => (
          <option key={bank} value={bank}>
            {bank}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      key={key}
      placeholder={label}
      value={form[key]}
      onChange={(e) =>
        setForm({
          ...form,
          [key]: e.target.value,
        })
      }
      className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
      required={!!required}
    />
  );
})}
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
