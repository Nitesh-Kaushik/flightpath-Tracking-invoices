import pdfParse from 'pdf-parse';
import * as XLSX from 'xlsx';

export interface ParsedInvoice {
  orderId: string | null;
  invoiceNo: string | null;
  trackingId: string | null;
  shippingAddress: string | null;
  totalAmount: number | null;
  gstNumber: string | null;
  gstAmount: number | null;
  sourceFile: string;
}

const PATTERNS = {
  orderId: /order\s*(?:id|no\.?|#)\s*:?\s*([A-Z0-9]{10,20})/i,
  invoiceNo: /invoice\s*(?:no\.?|#)\s*:?\s*([A-Z0-9/-]+)/i,
  trackingId: /(?:tracking|awb|courier)\s*(?:id|no\.?|#)\s*:?\s*([A-Z0-9]+)/i,
  gstNumber: /gstin?\s*:?\s*([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z])/i,
  gstAmount: /(?:igst|cgst|sgst|gst)\s*(?:amount)?\s*:?\s*₹?\s*([\d,]+\.?\d*)/i,
  totalAmount: /(?:grand\s*)?total\s*(?:amount)?\s*:?\s*₹?\s*([\d,]+\.?\d*)/i,
};

function extractAmount(text: string): number | null {
  const n = parseFloat(text.replace(/,/g, ''));
  return isNaN(n) ? null : n;
}

export async function parseInvoicePdf(buffer: Buffer, sourceFile: string): Promise<ParsedInvoice> {
  const { text } = await pdfParse(buffer);
  const normalized = text.replace(/\s+/g, ' ');

  const addressBlock = text.match(/(?:ship(?:ping)?\s*(?:to|address)|deliver(?:y)?\s*address)[:\s]*([\s\S]{20,300}?)(?:\n\n|invoice|gst|total)/i);

  return {
    orderId: normalized.match(PATTERNS.orderId)?.[1] ?? null,
    invoiceNo: normalized.match(PATTERNS.invoiceNo)?.[1] ?? null,
    trackingId: normalized.match(PATTERNS.trackingId)?.[1] ?? null,
    shippingAddress: addressBlock?.[1]?.trim().replace(/\s+/g, ' ') ?? null,
    totalAmount: extractAmount(normalized.match(PATTERNS.totalAmount)?.[1] ?? ''),
    gstNumber: normalized.match(PATTERNS.gstNumber)?.[1] ?? null,
    gstAmount: extractAmount(normalized.match(PATTERNS.gstAmount)?.[1] ?? ''),
    sourceFile,
  };
}

export function invoicesToExcel(invoices: ParsedInvoice[]): Buffer {
  const ws = XLSX.utils.json_to_sheet(
    invoices.map((inv) => ({
      'Order ID': inv.orderId,
      'Invoice No': inv.invoiceNo,
      'Tracking ID': inv.trackingId,
      'Shipping Address': inv.shippingAddress,
      'Total Amount': inv.totalAmount,
      'GST Number': inv.gstNumber,
      'GST Amount': inv.gstAmount,
      'Source File': inv.sourceFile,
    })),
  );
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Invoices');
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}
