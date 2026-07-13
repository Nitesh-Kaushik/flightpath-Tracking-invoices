'use client';

import { useRef } from 'react';
import Papa from 'papaparse';
import { Upload, Download } from 'lucide-react';
import { downloadExport } from '@/lib/api';

interface ImportExportButtonsProps {
  exportPath: string;
  exportFilename: string;
  onImport: (rows: Record<string, unknown>[]) => Promise<void>;
  importLabel?: string;
}

export function ImportExportButtons({
  exportPath,
  exportFilename,
  onImport,
  importLabel = 'Import CSV',
}: ImportExportButtonsProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (result) => {
        await onImport(result.data);
        if (fileRef.current) fileRef.current.value = '';
      },
    });
  }

  return (
    <div className="flex gap-2">
      <input ref={fileRef} type="file" accept=".csv,.xlsx" className="hidden" onChange={handleFile} />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-[var(--border)] hover:bg-slate-100"
      >
        <Upload size={14} />
        {importLabel}
      </button>
      <button
        type="button"
        onClick={() => downloadExport(exportPath, exportFilename)}
        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-[var(--border)] hover:bg-slate-100"
      >
        <Download size={14} />
        Export Excel
      </button>
    </div>
  );
}
