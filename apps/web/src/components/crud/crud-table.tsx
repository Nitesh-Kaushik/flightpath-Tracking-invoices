'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

interface Column<T> {
  key: keyof T | string;
  label: string;
  render?: (row: T) => React.ReactNode;
}

interface CrudTableProps<T extends { id: string }> {
  title: string;
  subtitle?: string;
  columns: Column<T>[];
  rows: T[];
  loading?: boolean;
  toolbar?: React.ReactNode;
  onDelete?: (id: string) => Promise<void>;
  onCreate?: () => void;
  createLabel?: string;

  selectedIds?: string[];
onSelectedIdsChange?: (ids: string[]) => void;
}

export function CrudTable<T extends { id: string }>({
  title,
  subtitle,
  columns,
  rows,
  loading,
  toolbar,
  onDelete,
  onCreate,
  createLabel = 'New',
  selectedIds = [],
  onSelectedIdsChange,
}: CrudTableProps<T>) {
  const [deleting, setDeleting] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold">{title}</h2>
          {subtitle && <p className="text-slate-500 text-sm mt-1">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          {toolbar}
          {onCreate && (
            <button
              type="button"
              onClick={onCreate}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-blue-600 hover:bg-blue-500 text-white"
            >
              <Plus size={14} />
              {createLabel}
            </button>
          )}
        </div>
      </header>

      <div className="rounded-xl border border-[var(--border)] overflow-hidden">
        <table className="w-full text-sm">
        <thead className="bg-[var(--surface)] text-slate-500 text-left">
  <tr>

    {onSelectedIdsChange && (
      <th className="p-3 w-10">
        <input
          type="checkbox"
          checked={
            rows.length > 0 &&
            selectedIds.length === rows.length
          }
          onChange={(e) => {
            if (e.target.checked) {
              onSelectedIdsChange(rows.map((r) => r.id));
            } else {
              onSelectedIdsChange([]);
            }
          }}
        />
      </th>
    )}

    {columns.map((c) => (
      <th key={String(c.key)} className="p-3">
        {c.label}
      </th>
    ))}

    {onDelete && <th className="p-3 w-16" />}
  </tr>
</thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={columns.length + 1} className="p-6 text-center text-slate-500">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={columns.length + 1} className="p-6 text-center text-slate-500">No records</td></tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-t border-[var(--border)]">
                  {onSelectedIdsChange && (
  <td className="p-3">
    <input
      type="checkbox"
      checked={selectedIds.includes(row.id)}
      onChange={(e) => {
        if (e.target.checked) {
          onSelectedIdsChange([...selectedIds, row.id]);
        } else {
          onSelectedIdsChange(
            selectedIds.filter((id) => id !== row.id)
          );
        }
      }}
    />
  </td>
)}
                  {columns.map((c) => (
                    <td key={String(c.key)} className="p-3">
                      {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key as string] ?? '—')}
                    </td>
                  ))}
                  {onDelete && (
                    <td className="p-3">
                      <button
                        type="button"
                        disabled={deleting === row.id}
                        onClick={async () => {
                          setDeleting(row.id);
                          await onDelete(row.id);
                          setDeleting(null);
                        }}
                        className="text-red-600 hover:text-red-800 disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
