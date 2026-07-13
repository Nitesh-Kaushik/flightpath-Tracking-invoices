import type { Response } from 'express';
import { prisma } from '@flipkart/database';
import type { AuthUser } from '../auth/jwt';
import { isElevated, ownerScope } from './rbac';

type OwnableModel = 'account' | 'card' | 'giftCard' | 'orderRun' | 'trackingEntry' | 'trackingSyncRun' | 'invoiceRecord' | 'inventoryItem';

const finders: Record<OwnableModel, (id: string) => Promise<{ ownerId: string | null } | null>> = {
  account: (id) => prisma.account.findUnique({ where: { id }, select: { ownerId: true } }),
  card: (id) => prisma.card.findUnique({ where: { id }, select: { ownerId: true } }),
  giftCard: (id) => prisma.giftCard.findUnique({ where: { id }, select: { ownerId: true } }),
  orderRun: (id) => prisma.orderRun.findUnique({ where: { id }, select: { ownerId: true } }),
  trackingEntry: (id) => prisma.trackingEntry.findUnique({ where: { id }, select: { ownerId: true } }),
  trackingSyncRun: (id) => prisma.trackingSyncRun.findUnique({ where: { id }, select: { ownerId: true } }),
  invoiceRecord: (id) => prisma.invoiceRecord.findUnique({ where: { id }, select: { ownerId: true } }),
  inventoryItem: (id) => prisma.inventoryItem.findUnique({ where: { id }, select: { ownerId: true } }),
};

export async function assertOwnsRecord(
  user: AuthUser,
  model: OwnableModel,
  id: string,
  res: Response,
): Promise<boolean> {
  if (isElevated(user.role)) return true;
  const row = await finders[model](id);
  if (!row || row.ownerId !== user.sub) {
    res.status(404).json({ error: 'Not found' });
    return false;
  }
  return true;
}

export { ownerScope };
