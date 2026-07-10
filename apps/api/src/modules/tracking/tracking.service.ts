import type { Response } from 'express';
import type { AuthUser } from '../../shared/auth/jwt';
import { sendExcel } from '../../shared/utils/export';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import { assertOwnsRecord } from '../../shared/services/ownership';
import { prisma } from '@flipkart/database';
import { enqueueTrackingSync, trackingQueue } from '../../jobs/queues/tracking-queue';
import * as trackingSyncControl from '../../jobs/tracking-sync-control';
import { FastTrackSchema, ReturnRefundSchema, RunTrackingSyncSchema } from './tracking.validators';
import * as trackingRepo from './tracking.repository';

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
        quantity: e.quantity,
        amount: e.amount?.toString(),
        order_placed_date: e.orderPlacedDate?.toISOString().slice(0, 10),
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

/**
 * Tracking tab "Run" button — logs into one Flipkart account and walks
 * Orders → See All Updates, saving each order's tracking info as it scrapes.
 * See packages/automation/src/flipkart-tracking-sync.ts for the workflow.
 */
export async function runTrackingSync(user: AuthUser, body: unknown) {
  const { accountId, period } = RunTrackingSyncSchema.parse(body);
  const scope = ownerScope(user);

  const account = await prisma.account.findFirst({ where: { id: accountId, ...scope } });
  if (!account) {
    return { status: 404 as const, body: { error: 'Account not found' } };
  }

  const run = await trackingRepo.createTrackingSyncRun({
    ownerId: assignOwnerId(user),
    accountId,
    period,
  });

  await enqueueTrackingSync(run.id, accountId, period);

  return { status: 201 as const, body: run };
}

export async function listTrackingSyncRuns(user: AuthUser) {
  return trackingRepo.findTrackingSyncRuns(ownerScope(user));
}

/**
 * Stop button — flips DB status to Cancelled immediately (unblocks the Run
 * button right away) and signals the in-memory flag the worker polls inside
 * its login/scrape loops for a graceful browser close.
 */
export async function cancelTrackingSync(user: AuthUser, id: string) {
  const scope = ownerScope(user);
  const run = await prisma.trackingSyncRun.findFirst({ where: { id, ...scope } });
  if (!run) {
    return { status: 404 as const, body: { error: 'Sync run not found' } };
  }

  if (!['Queued', 'LoggingIn', 'Running'].includes(run.status)) {
    return { status: 200 as const, body: { alreadyStopped: true } };
  }

  trackingSyncControl.requestCancel(id);
  await trackingQueue.getJob(`tracking-${id}`).then((job) => {
    if (job) return job.remove().catch(() => {});
    return undefined;
  });

  const updated = await trackingRepo.markTrackingSyncRunCancelled(id);
  return { status: 200 as const, body: updated };
}

/** Stop All — cancels every active (Queued/LoggingIn/Running) sync run in scope. */
export async function cancelAllTrackingSync(user: AuthUser) {
  const scope = ownerScope(user);
  const active = await trackingRepo.findActiveTrackingSyncRuns(scope);

  for (const run of active) {
    trackingSyncControl.requestCancel(run.id);
    await trackingQueue.getJob(`tracking-${run.id}`).then((job) => (job ? job.remove().catch(() => {}) : undefined));
    await trackingRepo.markTrackingSyncRunCancelled(run.id).catch(() => {});
  }

  return { status: 200 as const, body: { stopped: active.length } };
}
