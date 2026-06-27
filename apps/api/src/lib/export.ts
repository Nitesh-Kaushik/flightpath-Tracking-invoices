import * as XLSX from 'xlsx';

export function toExcelBuffer<T extends Record<string, unknown>>(
  rows: T[],
  sheetName = 'Export',
): Buffer {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

export function sendExcel(res: import('express').Response, rows: Record<string, unknown>[], filename: string): void {
  const buf = toExcelBuffer(rows);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
  res.send(buf);
}
