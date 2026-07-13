import type { Response } from 'express';
import type { AuthUser } from '../../shared/auth/jwt';
import { sendExcel } from '../../shared/utils/export';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import { assertOwnsRecord } from '../../shared/services/ownership';
import { FastTrackSchema, ReturnRefundSchema } from './tracking.validators';
import * as trackingRepo from './tracking.repository';
import * as desktopService from '../desktop/desktop.service';
import { prisma } from '@flipkart/database';

const accountSelect = { account: { select: { email: true } } };

export async function listRecent(user: AuthUser) {
  return trackingRepo.findTrackingEntries({ source: 'Internal', ...ownerScope(user) }, accountSelect, 100);
}

export async function listFast(user: AuthUser) {
  return trackingRepo.findTrackingEntries({ source: 'FastTrack', ...ownerScope(user) }, accountSelect, 100);
}

export async function createFast(user: AuthUser, body: unknown) {
  const { flipkartOrderId } = FastTrackSchema.parse(body);
  const entry = await trackingRepo.createTrackingEntry({
    flipkartOrderId,
    source: 'FastTrack',
    ownerId: assignOwnerId(user),
  });
  return { status: 201 as const, body: entry };
}

export async function listMerged(user: AuthUser) {
  return trackingRepo.findTrackingEntriesMerged(ownerScope(user));
}

export async function exportTracking(user: AuthUser, res: Response) {
  const scope = ownerScope(user);
  const entries = await trackingRepo.findTrackingEntriesForExport(scope);

  const orderIds = entries.map((e) => e.flipkartOrderId);
  const invoices = await trackingRepo.findInvoicesByOrderIds(orderIds, scope);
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
}

export async function updateReturnRefund(user: AuthUser, id: string, body: unknown, res: Response) {
  if (!(await assertOwnsRecord(user, 'trackingEntry', id, res))) return null;
  const data = ReturnRefundSchema.parse(body);
  const entry = await trackingRepo.updateTrackingEntry(id, data);
  return { status: 200 as const, body: entry };
}

/** Queue My Orders scrape — local agent Chrome when EXE/VPS; job queue when local. */
export async function scrapeTracking(user: AuthUser, body: unknown) {
  const { accountIds } = (body ?? {}) as { accountIds?: string[] };
  const scope = ownerScope(user);
  const rows = await prisma.account.findMany({
    where: {
      ...scope,
      ...(accountIds?.length ? { id: { in: accountIds.slice(0, 30) } } : {}),
    },
    take: 50,
    select: { id: true, storageState: true },
  });
  const ids = rows.filter((a) => a.storageState != null).slice(0, 30).map((a) => a.id);

  if (!ids.length) {
    return {
      status: 200 as const,
      body: { queued: 0, message: 'No accounts with a saved session. Log in first.' },
    };
  }

  const job = await desktopService.enqueueDesktopJob(user, {
    action: 'TRACKING_SCRAPE',
    accountIds: ids,
  });
  const mode = desktopService.shouldRunAutomationOnServer() ? 'server' : 'agent';
  return {
    status: 200 as const,
    body: {
      queued: ids.length,
      mode,
      jobId: job.id,
      message:
        mode === 'agent'
          ? `Tracking scrape queued for local agent (${ids.length}). Chrome on your PC; rows sync to server.`
          : `Tracking job ${job.id} queued — keep local agent running with DATABASE_URL for this DB.`,
    },
  };
}
