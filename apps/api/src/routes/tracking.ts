import { Router } from 'express';
import { z } from 'zod';
import { prisma, ReturnStatus, RefundStatus } from '@flipkart/database';
import { requirePermission } from '../middleware/auth';
import { sendExcel } from '../lib/export';
import { assignOwnerId, ownerScope } from '../lib/rbac';
import { assertOwnsRecord } from '../lib/ownership';
import { paramId } from '../lib/params';

export const trackingRouter = Router();

trackingRouter.get('/recent', requirePermission('tracking'), async (req, res, next) => {
  try {
    const entries = await prisma.trackingEntry.findMany({
      where: { source: 'Internal', ...ownerScope(req.user!) },
      orderBy: { capturedAt: 'desc' },
      take: 100,
      include: { account: { select: { email: true } } },
    });
    res.json(entries);
  } catch (err) {
    next(err);
  }
});

trackingRouter.get('/fast', requirePermission('tracking'), async (req, res, next) => {
  try {
    const entries = await prisma.trackingEntry.findMany({
      where: { source: 'FastTrack', ...ownerScope(req.user!) },
      orderBy: { capturedAt: 'desc' },
      take: 100,
      include: { account: { select: { email: true } } },
    });
    res.json(entries);
  } catch (err) {
    next(err);
  }
});

trackingRouter.post('/fast', requirePermission('tracking'), async (req, res, next) => {
  try {
    const { flipkartOrderId } = z.object({ flipkartOrderId: z.string().min(5) }).parse(req.body);
    const entry = await prisma.trackingEntry.create({
      data: { flipkartOrderId, source: 'FastTrack', ownerId: assignOwnerId(req.user!) },
    });
    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
});

trackingRouter.get('/merged', requirePermission('tracking'), async (req, res, next) => {
  try {
    const entries = await prisma.trackingEntry.findMany({
      where: ownerScope(req.user!),
      orderBy: { updatedAt: 'desc' },
      include: { account: { select: { email: true } }, orderRun: { select: { productUrl: true, pinCode: true } } },
    });
    res.json(entries);
  } catch (err) {
    next(err);
  }
});

trackingRouter.get('/export', requirePermission('tracking'), async (req, res, next) => {
  try {
    const scope = ownerScope(req.user!);
    const entries = await prisma.trackingEntry.findMany({
      where: scope,
      orderBy: { updatedAt: 'desc' },
      include: {
        account: { select: { email: true, mobile: true, otpKey: true } },
        orderRun: { select: { productUrl: true, pinCode: true, addressMobile: true } },
      },
    });

    const orderIds = entries.map((e) => e.flipkartOrderId);
    const invoices = await prisma.invoiceRecord.findMany({
      where: { orderId: { in: orderIds }, ...scope },
    });
    const invoiceByOrder = new Map(invoices.map((i) => [i.orderId, i]));

    sendExcel(
      res,
      entries.map((e) => {
        const inv = invoiceByOrder.get(e.flipkartOrderId);
        return {
          order_id: e.flipkartOrderId,
          tracking_id: e.trackingId,
          gst: e.gstNumber ?? inv?.gstNumber ?? '',
          pincode: e.pinCode ?? e.orderRun?.pinCode ?? '',
          status: e.deliveryStatus,
          product: e.orderItemName,
          amount: e.amount?.toString(),
          delivery_date: e.deliveryDate?.toISOString().slice(0, 10),
          payment_mode: e.paymentMode,
          delivery_otp: e.deliveryOtp,
          return_status: e.returnStatus,
          refund_status: e.refundStatus,
          account_email: e.account?.email,
          account_mobile: e.account?.mobile ?? e.orderRun?.addressMobile,
          otp_key: e.account?.otpKey,
          source: e.source,
        };
      }),
      'master-tracking-report.xlsx',
    );
  } catch (err) {
    next(err);
  }
});

trackingRouter.patch('/:id/return-refund', requirePermission('tracking'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!(await assertOwnsRecord(req.user!, 'trackingEntry', id, res))) return;

    const data = z
      .object({
        returnStatus: z.nativeEnum(ReturnStatus).optional(),
        refundStatus: z.nativeEnum(RefundStatus).optional(),
        returnNotes: z.string().optional().nullable(),
      })
      .parse(req.body);

    const entry = await prisma.trackingEntry.update({ where: { id }, data });
    res.json(entry);
  } catch (err) {
    next(err);
  }
});
