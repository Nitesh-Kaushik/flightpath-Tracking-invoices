import type { Prisma } from '@flipkart/database';
import { prisma } from '@flipkart/database';

export async function findTrackingEntries(
  where: Prisma.TrackingEntryWhereInput,
  include?: Prisma.TrackingEntryInclude,
  take?: number,
) {
  return prisma.trackingEntry.findMany({
    where,
    orderBy: { capturedAt: 'desc' },
    take,
    include,
  });
}

export async function findTrackingEntriesMerged(where: object) {
  return prisma.trackingEntry.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: { account: { select: { email: true } }, orderRun: { select: { productUrl: true, pinCode: true } } },
  });
}

export async function findTrackingEntriesForExport(where: object) {
  return prisma.trackingEntry.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: {
      account: { select: { email: true, mobile: true, otpKey: true } },
      orderRun: { select: { productUrl: true, pinCode: true, addressMobile: true } },
    },
  });
}

export async function createTrackingEntry(data: object) {
  return prisma.trackingEntry.create({ data: data as Parameters<typeof prisma.trackingEntry.create>[0]['data'] });
}

export async function updateTrackingEntry(id: string, data: object) {
  return prisma.trackingEntry.update({ where: { id }, data: data as Parameters<typeof prisma.trackingEntry.update>[0]['data'] });
}

export async function findInvoicesByOrderIds(orderIds: string[], where: object) {
  return prisma.invoiceRecord.findMany({
    where: { orderId: { in: orderIds }, ...where },
  });
}

export async function createTrackingSyncRun(data: {
  ownerId: string | null;
  accountId: string;
  period: string;
}) {
  return prisma.trackingSyncRun.create({ data });
}

export async function findTrackingSyncRuns(where: object) {
  return prisma.trackingSyncRun.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: { account: { select: { email: true } } },
  });
}

export async function findTrackingSyncRunById(id: string) {
  return prisma.trackingSyncRun.findUnique({ where: { id } });
}

const ACTIVE_SYNC_STATUSES = ['Queued', 'LoggingIn', 'Running'] as const;

export async function findActiveTrackingSyncRuns(where: object) {
  return prisma.trackingSyncRun.findMany({
    where: { ...where, status: { in: [...ACTIVE_SYNC_STATUSES] } },
  });
}

export async function markTrackingSyncRunCancelled(id: string) {
  return prisma.trackingSyncRun.update({
    where: { id },
    data: { status: 'Cancelled', errorMessage: 'Cancelled by user' },
  });
}
