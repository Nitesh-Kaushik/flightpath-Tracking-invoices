import { prisma } from '@flipkart/database';
import {
  computeSubscriptionEndsAt,
  buildSubscriptionData,
} from '../../shared/services/tenant-subscription';

export async function findAllTenants() {
  return prisma.tenant.findMany({ orderBy: { name: 'asc' } });
}

export async function findTenantById(id: string) {
  return prisma.tenant.findUnique({ where: { id } });
}

export async function createTenant(data: {
  name: string;
  code: string;
  billingEmail: string | null;
  isActive: boolean;
  subscriptionMonths: number;
  subscriptionStartsAt: Date;
  subscriptionEndsAt: Date | null;
}) {
  return prisma.tenant.create({ data });
}

export async function updateTenant(
  id: string,
  data: {
    name?: string;
    code?: string;
    billingEmail?: string | null;
    subscriptionMonths: number;
    subscriptionStartsAt: Date;
    subscriptionEndsAt: Date;
    isActive: boolean;
  },
) {
  return prisma.tenant.update({ where: { id }, data });
}

export async function renewTenant(id: string, sub: ReturnType<typeof buildSubscriptionData>) {
  return prisma.tenant.update({
    where: { id },
    data: { isActive: true, ...sub },
  });
}

export async function countUsersByTenant(tenantId: string) {
  return prisma.user.count({ where: { tenantId } });
}

export async function deleteTenant(id: string) {
  return prisma.tenant.delete({ where: { id } });
}

export async function deactivateExpiredTenants(): Promise<void> {
  const now = new Date();
  const tenants = await prisma.tenant.findMany();
  for (const t of tenants) {
    const endsAt = t.subscriptionEndsAt ?? computeSubscriptionEndsAt(t.subscriptionStartsAt, t.subscriptionMonths);
    if (!t.subscriptionEndsAt) {
      await prisma.tenant.update({ where: { id: t.id }, data: { subscriptionEndsAt: endsAt } });
    }
    if (t.isActive && endsAt < now) {
      await prisma.tenant.update({ where: { id: t.id }, data: { isActive: false } });
    }
  }
}
