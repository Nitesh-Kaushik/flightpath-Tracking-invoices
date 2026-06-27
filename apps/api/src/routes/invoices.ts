import { Router } from 'express';
import multer from 'multer';
import { prisma } from '@flipkart/database';
import { parseInvoicePdf, invoicesToExcel } from '@flipkart/automation';
import { requirePermission } from '../middleware/auth';
import { assignOwnerId, ownerScope } from '../lib/rbac';

export const invoicesRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

invoicesRouter.get('/', requirePermission('invoiceOrders'), async (req, res, next) => {
  try {
    const records = await prisma.invoiceRecord.findMany({
      where: ownerScope(req.user!),
      orderBy: { parsedAt: 'desc' },
    });
    res.json(records);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/parse', requirePermission('invoices'), upload.array('pdfs', 50), async (req, res, next) => {
  try {
    const files = req.files as Express.Multer.File[];
    if (!files?.length) return res.status(400).json({ error: 'No PDF files uploaded' });

    const parsed = await Promise.all(
      files.map((f) => parseInvoicePdf(f.buffer, f.originalname)),
    );

    const ownerId = assignOwnerId(req.user!);
    await prisma.$transaction(
      parsed.map((inv) =>
        prisma.invoiceRecord.create({
          data: {
            ownerId,
            orderId: inv.orderId,
            invoiceNo: inv.invoiceNo,
            trackingId: inv.trackingId,
            shippingAddress: inv.shippingAddress,
            totalAmount: inv.totalAmount,
            gstNumber: inv.gstNumber,
            gstAmount: inv.gstAmount,
            pdfPath: inv.sourceFile,
          },
        }),
      ),
    );

    const excel = invoicesToExcel(parsed);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=invoices-parsed.xlsx');
    res.send(excel);
  } catch (err) {
    next(err);
  }
});
