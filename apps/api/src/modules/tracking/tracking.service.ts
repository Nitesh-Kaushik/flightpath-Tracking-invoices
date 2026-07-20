import type { Response } from 'express';
import type { AuthUser } from '../../shared/auth/jwt';
import { sendExcel } from '../../shared/utils/export';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import { assertOwnsRecord } from '../../shared/services/ownership';
import { prisma, OtpSessionStatus } from '@flipkart/database';
import { otpSessionManager } from '@flipkart/automation';
import { enqueueTrackingSync, removeTrackingSyncJob, removeTrackingSyncJobs } from '../../jobs/queues/tracking-queue';
import * as trackingSyncControl from '../../jobs/tracking-sync-control';
import { runTrackingSyncInline } from '../../jobs/tracking-sync-processor';
import { isRedisAvailable } from '../../shared/redis-health';
import { broadcastTrackingSync } from '../../socket';
import { FastTrackSchema, ReturnRefundSchema, RunTrackingSyncSchema, TrackingManualOtpSchema, TrackingListQuerySchema } from './tracking.validators';
import * as trackingRepo from './tracking.repository';
import * as desktopService from '../desktop/desktop.service';

function decimalToNumber(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toNumber' in value &&
    typeof (value as { toNumber: () => number }).toNumber === 'function'
  ) {
    const n = (value as { toNumber: () => number }).toNumber();
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function paymentOptionLabel(option: string | null | undefined): string | null {
  if (!option) return null;
  if (option === 'GiftCard') return 'Gift Card';
  if (option === 'COD') return 'Cash on Delivery';
  if (option === 'Card') return 'Card';
  return option;
}

function isWeakProductName(name: string | null | undefined): boolean {
  if (!name) return true;
  return /^(color|size|seller|qty|quantity|unknown product)\s*:/i.test(name.trim()) || /^unknown product$/i.test(name.trim());
}

/** Clean scraped status strings that glued Flipkart chrome (e.g. "Delivered on Jun 19 GST &"). */
function sanitizeDeliveryStatusDisplay(status: string | null | undefined): string {
  if (!status) return 'Unknown';
  let s = status.replace(/\s+/g, ' ').trim();
  s = s.replace(/\s*(?:GST|Payment|Invoice|Seller|Qty|Color|Size|Download|Rate|&).*$/i, '').trim();
  const datePart =
    '(?:(?:[A-Za-z]{3},?\\s+)?\\d{1,2}(?:st|nd|rd|th)?\\s+[A-Za-z]{3,9}(?:\\.?,?\\s*\'?\\d{2,4})?|[A-Za-z]{3,9}\\s+\\d{1,2}(?:,?\\s*\'?\\d{2,4})?)';
  const delivered = s.match(new RegExp(`^(Delivered(?:\\s+on\\s+${datePart})?)`, 'i'));
  if (delivered) return delivered[1].trim();
  const cancelled = s.match(new RegExp(`^(Cancelled(?:\\s+on\\s+${datePart})?)`, 'i'));
  if (cancelled) return cancelled[1].trim();
  if (/^Cancelled\b/i.test(s)) return 'Cancelled';
  return s.slice(0, 80) || 'Unknown';
}

function cleanProductDisplay(name: string | null | undefined): string | null {
  if (!name) return null;
  let s = name.replace(/\s+/g, ' ').trim();
  s = s.replace(/^(Color|Size)\s*:\s*([A-Za-z0-9 /+-]+?)(?=Payment|Seller|Qty|Amount|₹|Deliver|Cancel|$)/i, (_, _k, v) =>
    String(v).trim(),
  );
  s = s.replace(/(Payment|Seller|Qty|Amount|Delivered|Cancelled|GST).*$/i, '').trim();
  if (!s || isWeakProductName(s)) return null;
  return s.slice(0, 200);
}

type EnrichOrderRun = Awaited<ReturnType<typeof trackingRepo.findOrderRunsByFlipkartOrderIds>>[number];
type EnrichInvoice = Awaited<ReturnType<typeof trackingRepo.findInvoicesByOrderIds>>[number];

async function enrichTrackingPage<T extends { items: Array<Record<string, unknown> & { flipkartOrderId: string }> }>(
  page: T,
  scope: object,
): Promise<T> {
  const orderIds = [...new Set(page.items.map((e) => e.flipkartOrderId).filter(Boolean))];
  if (!orderIds.length) {
    return {
      ...page,
      items: page.items.map((e) => ({
        ...e,
        amount: decimalToNumber(e.amount),
        quantity: e.quantity ?? null,
      })),
    };
  }

  const [orderRuns, invoices] = await Promise.all([
    trackingRepo.findOrderRunsByFlipkartOrderIds(orderIds, scope),
    trackingRepo.findInvoicesByOrderIds(orderIds, scope),
  ]);

  const runByOrder = new Map<string, EnrichOrderRun>();
  for (const r of orderRuns) {
    if (r.flipkartOrderId && !runByOrder.has(r.flipkartOrderId)) runByOrder.set(r.flipkartOrderId, r);
  }
  const invByOrder = new Map<string, EnrichInvoice>();
  for (const inv of invoices) {
    if (inv.orderId && !invByOrder.has(inv.orderId)) invByOrder.set(inv.orderId, inv);
  }

  return {
    ...page,
    items: page.items.map((e) => {
      const run = runByOrder.get(e.flipkartOrderId);
      const inv = invByOrder.get(e.flipkartOrderId);
      const linkedRun = e.orderRun as
        | {
            pinCode?: string | null;
            quantity?: number | null;
            totalPrice?: unknown;
            cartTotal?: unknown;
            paymentOption?: string | null;
            gstNumber?: string | null;
            productVariant?: string | null;
            productColor?: string | null;
          }
        | null
        | undefined;

      let quantity = (e.quantity as number | null | undefined) ?? null;
      if (quantity == null) quantity = linkedRun?.quantity ?? run?.quantity ?? null;

      let amount = decimalToNumber(e.amount);
      if (amount == null) {
        amount =
          decimalToNumber(linkedRun?.cartTotal) ??
          decimalToNumber(linkedRun?.totalPrice) ??
          decimalToNumber(run?.cartTotal) ??
          decimalToNumber(run?.totalPrice) ??
          decimalToNumber(inv?.totalAmount);
      }

      let paymentMode = (e.paymentMode as string | null | undefined) ?? null;
      if (!paymentMode) {
        paymentMode = paymentOptionLabel(linkedRun?.paymentOption) ?? paymentOptionLabel(run?.paymentOption);
      }

      const deliveryStatus = sanitizeDeliveryStatusDisplay(
        (e.deliveryStatus as string | null | undefined) || 'Unknown',
      );

      let orderItemName = cleanProductDisplay(e.orderItemName as string | null | undefined);
      if (!orderItemName || isWeakProductName(orderItemName)) {
        const source = linkedRun ?? run;
        if (source) {
          const bits = [source.productVariant, source.productColor].filter(Boolean);
          if (bits.length) orderItemName = bits.join(' · ');
        }
        if (!orderItemName) orderItemName = cleanProductDisplay(e.orderItemName as string | null | undefined);
      }

      let pinCode = (e.pinCode as string | null | undefined) ?? null;
      if (!pinCode) pinCode = linkedRun?.pinCode ?? run?.pinCode ?? null;

      let gstNumber = (e.gstNumber as string | null | undefined) ?? null;
      if (!gstNumber) gstNumber = linkedRun?.gstNumber ?? run?.gstNumber ?? inv?.gstNumber ?? null;

      return {
        ...e,
        quantity,
        amount,
        paymentMode,
        deliveryStatus,
        orderItemName,
        pinCode,
        gstNumber,
      };
    }),
  };
}

export async function listRecent(user: AuthUser, query: unknown = {}) {
  const { page, pageSize } = TrackingListQuerySchema.parse(query);
  const scope = ownerScope(user);
  const result = await trackingRepo.findTrackingEntriesPage(
    { source: 'Internal', ...scope },
    { page, pageSize, orderBy: 'capturedAt' },
  );
  return enrichTrackingPage(result, scope);
}

export async function listFast(user: AuthUser, query: unknown = {}) {
  const { page, pageSize } = TrackingListQuerySchema.parse(query);
  const scope = ownerScope(user);
  const result = await trackingRepo.findTrackingEntriesPage(
    { source: 'FastTrack', ...scope },
    { page, pageSize, orderBy: 'capturedAt' },
  );
  return enrichTrackingPage(result, scope);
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

export async function listMerged(user: AuthUser, query: unknown = {}) {
  const { page, pageSize } = TrackingListQuerySchema.parse(query);
  const scope = ownerScope(user);
  const result = await trackingRepo.findTrackingEntriesPage(scope, {
    page,
    pageSize,
    orderBy: 'updatedAt',
  });
  return enrichTrackingPage(result, scope);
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

/** Queue shallow My Orders scrape via desktop agent (EXE/VPS) or local job table. */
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

/**
 * Tracking tab "Run" — logs into one Flipkart account and walks
 * Orders → See All Updates. EXE/VPS: desktop agent; local: BullMQ/inline.
 */
async function cancelStaleActiveRuns(accountId: string, scope: object): Promise<void> {
  const stale = await prisma.trackingSyncRun.findMany({
    where: { accountId, ...scope, status: { in: ['Queued', 'LoggingIn', 'Running'] } },
  });
  if (stale.length === 0) return;

  console.log(`[tracking-sync] Cancelling ${stale.length} stale active run(s) for account ${accountId}`);
  const redisOk = await isRedisAvailable();
  for (const run of stale) {
    await trackingRepo.markTrackingSyncRunCancelled(run.id).catch(() => {});
    broadcastTrackingSync(run.id, 'Cancelled', { message: 'Replaced by new sync run' });
    await trackingSyncControl.requestCancel(run.id);
    if (redisOk) {
      await removeTrackingSyncJob(run.id);
    }
  }
}

export async function runTrackingSync(user: AuthUser, body: unknown) {
  const { accountId, period } = RunTrackingSyncSchema.parse(body);
  const scope = ownerScope(user);

  const account = await prisma.account.findFirst({ where: { id: accountId, ...scope } });
  if (!account) {
    return { status: 404 as const, body: { error: 'Account not found' } };
  }

  await cancelStaleActiveRuns(accountId, scope);

  const run = await trackingRepo.createTrackingSyncRun({
    ownerId: assignOwnerId(user),
    accountId,
    period,
  });

  // Production EXE: Chrome on operator PC (needs DATABASE_URL on agent for TrackingSyncBot).
  if (!desktopService.shouldRunAutomationOnServer()) {
    await desktopService.enqueueDesktopJob(user, {
      action: 'TRACKING_SYNC',
      accountIds: [accountId],
      payload: { trackingSyncRunId: run.id, period },
    });
    return {
      status: 201 as const,
      body: {
        ...run,
        mode: 'agent',
        message: 'Tracking sync queued for local agent — Chrome on your PC; rows sync to server.',
      },
    };
  }

  try {
    const redisOk = await isRedisAvailable();
    if (redisOk) {
      try {
        await enqueueTrackingSync(run.id, accountId, period);
      } catch (err) {
        console.warn('[tracking-sync] Queue enqueue failed — running inline:', err);
        runTrackingSyncInline(run.id, accountId, period);
      }
    } else {
      console.warn('[tracking-sync] Redis unavailable — running sync inline (Chrome will open directly)');
      runTrackingSyncInline(run.id, accountId, period);
    }
  } catch (err) {
    await trackingRepo.markTrackingSyncRunCancelled(run.id).catch(() => {});
    const message = err instanceof Error ? err.message : 'Failed to start sync';
    throw new Error(message);
  }

  return { status: 201 as const, body: { ...run, mode: 'server' } };
}

export async function listTrackingSyncRuns(user: AuthUser) {
  const scope = ownerScope(user);
  await prisma.trackingSyncRun
    .updateMany({
      where: {
        ...scope,
        status: 'Queued',
        createdAt: { lt: new Date(Date.now() - 3 * 60 * 1000) },
      },
      data: { status: 'Cancelled', errorMessage: 'Timed out in queue — click Run again' },
    })
    .catch(() => {});
  return trackingRepo.findTrackingSyncRuns(scope);
}

export async function cancelTrackingSync(user: AuthUser, id: string) {
  const scope = ownerScope(user);
  const run = await prisma.trackingSyncRun.findFirst({ where: { id, ...scope } });
  if (!run) {
    return { status: 404 as const, body: { error: 'Sync run not found' } };
  }

  if (!['Queued', 'LoggingIn', 'Running'].includes(run.status)) {
    return { status: 200 as const, body: { alreadyStopped: true } };
  }

  const updated = await trackingRepo.markTrackingSyncRunCancelled(id);
  broadcastTrackingSync(id, 'Cancelled', { message: 'Cancelled by user' });
  await trackingSyncControl.requestCancel(id);
  if (await isRedisAvailable()) {
    await removeTrackingSyncJob(id);
  }
  return { status: 200 as const, body: updated };
}

export async function cancelAllTrackingSync(user: AuthUser) {
  const scope = ownerScope(user);
  const active = await trackingRepo.findActiveTrackingSyncRuns(scope);

  const ids = active.map((r) => r.id);

  for (const run of active) {
    await trackingRepo.markTrackingSyncRunCancelled(run.id).catch(() => {});
    broadcastTrackingSync(run.id, 'Cancelled', { message: 'Cancelled by user' });
  }

  await trackingSyncControl.requestCancelAll(ids);
  if (await isRedisAvailable()) {
    await removeTrackingSyncJobs(ids);
  }

  return { status: 200 as const, body: { stopped: active.length } };
}

/** Permanently remove a sync run card. Cancels first if still active. */
export async function deleteTrackingSyncRun(user: AuthUser, id: string, res: Response) {
  if (!(await assertOwnsRecord(user, 'trackingSyncRun', id, res))) return null;

  const scope = ownerScope(user);
  const run = await prisma.trackingSyncRun.findFirst({ where: { id, ...scope } });
  if (!run) {
    res.status(404).json({ error: 'Sync run not found' });
    return null;
  }

  if (['Queued', 'LoggingIn', 'Running'].includes(run.status)) {
    await trackingRepo.markTrackingSyncRunCancelled(id).catch(() => {});
    broadcastTrackingSync(id, 'Cancelled', { message: 'Cancelled by user' });
    await trackingSyncControl.requestCancel(id);
    if (await isRedisAvailable()) {
      await removeTrackingSyncJob(id);
    }
  }

  await trackingRepo.deleteTrackingSyncRun(id);
  return { status: 200 as const, body: { deleted: true, id } };
}

export async function getPendingOtp(user: AuthUser, id: string, res: Response) {
  if (!(await assertOwnsRecord(user, 'trackingSyncRun', id, res))) return null;

  const run = await prisma.trackingSyncRun.findUnique({
    where: { id },
    include: { account: { select: { email: true } } },
  });
  if (!run) {
    res.status(404).json({ error: 'Sync run not found' });
    return null;
  }

  const baseWhere = {
    status: OtpSessionStatus.Pending,
    expiresAt: { gt: new Date() },
  };

  let session =
    run.otpSessionId != null
      ? await prisma.otpSession.findFirst({
          where: { id: run.otpSessionId, ...baseWhere },
          select: { id: true, accountEmail: true, expiresAt: true },
        })
      : null;

  if (!session && run.account?.email) {
    session = await prisma.otpSession.findFirst({
      where: {
        accountEmail: run.account.email,
        orderRunId: null,
        ...baseWhere,
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, accountEmail: true, expiresAt: true },
    });
  }

  return { status: 200 as const, body: { session } };
}

export async function submitManualOtp(user: AuthUser, id: string, body: unknown, res: Response) {
  if (!(await assertOwnsRecord(user, 'trackingSyncRun', id, res))) return null;

  const { sessionId, otp } = TrackingManualOtpSchema.parse(body);
  await otpSessionManager.resolveManualOtp(sessionId, otp);
  return { status: 200 as const, body: { success: true, message: 'Manual OTP submitted — sync resumed' } };
}
