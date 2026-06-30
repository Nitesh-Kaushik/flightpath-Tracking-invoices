import type { AuthUser } from '../../shared/auth/jwt';
import { parseInvoicePdf, invoicesToExcel } from '@flipkart/automation';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import * as invoicesRepo from './invoices.repository';

export async function listInvoices(user: AuthUser) {
  return invoicesRepo.findInvoiceRecords(ownerScope(user));
}

export async function parseInvoices(user: AuthUser, files: Express.Multer.File[] | undefined) {
  if (!files?.length) {
    return { status: 400 as const, body: { error: 'No PDF files uploaded' }, excel: null as Buffer | null };
  }

  const parsed = await Promise.all(
    files.map((f) => parseInvoicePdf(f.buffer, f.originalname)),
  );

  const ownerId = assignOwnerId(user);
  await invoicesRepo.createInvoiceRecords(
    parsed.map((inv) => ({
      ownerId,
      orderId: inv.orderId,
      invoiceNo: inv.invoiceNo,
      trackingId: inv.trackingId,
      shippingAddress: inv.shippingAddress,
      totalAmount: inv.totalAmount,
      gstNumber: inv.gstNumber,
      gstAmount: inv.gstAmount,
      pdfPath: inv.sourceFile,
    })),
  );

  const excel = invoicesToExcel(parsed);
  return { status: 200 as const, body: null, excel };
}
