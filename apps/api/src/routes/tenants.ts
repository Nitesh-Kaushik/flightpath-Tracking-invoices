import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@flipkart/database';
import { requireAuth, requirePermission } from '../middleware/auth';
import { paramId } from '../lib/params';
import { isSuperAdmin } from '../lib/rbac';
import {
  buildSubscriptionData,
  computeSubscriptionEndsAt,
  isSubscriptionActive,
  resolveSubscriptionEndsAt,
  subscriptionDaysRemaining,
  type TenantSubscriptionFields,
} from '../lib/tenant-subscription';

export const tenantsRouter = Router();
tenantsRouter.use(requireAuth);

const TenantSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(2).regex(/^[a-z0-9-]+$/),
  billingEmail: z.string().email().optional().nullable(),
  isActive: z.boolean().optional(),
  subscriptionMonths: z.coerce.number().int().min(1).max(120).optional(),
  subscriptionStartsAt: z.coerce.date().optional(),
});

function enrichTenant<T extends TenantSubscriptionFields>(tenant: T) {
  const subscriptionActive = isSubscriptionActive(tenant);
  const endsAt = resolveSubscriptionEndsAt(tenant);
  return {
    ...tenant,
    subscriptionEndsAt: endsAt,
    subscriptionActive,
    subscriptionDaysRemaining: subscriptionActive
      ? subscriptionDaysRemaining(tenant)
      : 0,
  };
}

async function deactivateExpiredTenants(): Promise<void> {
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

tenantsRouter.get('/', requirePermission('tenants'), async (_req, res, next) => {
  try {
    await deactivateExpiredTenants();
    const tenants = await prisma.tenant.findMany({ orderBy: { name: 'asc' } });
    res.json(tenants.map(enrichTenant));
  } catch (err) {
    next(err);
  }
});

tenantsRouter.post('/', requirePermission('tenants'), async (req, res, next) => {
  try {
    if (!isSuperAdmin(req.user!.role)) {
      return res.status(403).json({ error: 'Only super-admin can create tenants' });
    }
    const data = TenantSchema.parse(req.body);
    const months = data.subscriptionMonths ?? 12;
    const startsAt = data.subscriptionStartsAt ?? new Date();
    const sub = buildSubscriptionData(months, startsAt);
    const tenant = await prisma.tenant.create({
      data: {
        name: data.name,
        code: data.code,
        billingEmail: data.billingEmail ?? null,
        isActive: data.isActive ?? true,
        ...sub,
      },
    });
    res.status(201).json(enrichTenant(tenant));
  } catch (err) {
    next(err);
  }
});

tenantsRouter.patch('/:id', requirePermission('tenants'), async (req, res, next) => {
  try {
    if (!isSuperAdmin(req.user!.role)) {
      return res.status(403).json({ error: 'Only super-admin can update tenants' });
    }
    const data = TenantSchema.partial().parse(req.body);
    const existing = await prisma.tenant.findUnique({ where: { id: paramId(req) } });
    if (!existing) return res.status(404).json({ error: 'Tenant not found' });

    const months = data.subscriptionMonths ?? existing.subscriptionMonths;
    const startsAt = data.subscriptionStartsAt ?? existing.subscriptionStartsAt;
    const subscriptionEndsAt = computeSubscriptionEndsAt(startsAt, months);
    const now = new Date();
    const isActive =
      data.isActive !== undefined
        ? data.isActive && subscriptionEndsAt > now
        : existing.isActive && subscriptionEndsAt > now;

    const tenant = await prisma.tenant.update({
      where: { id: existing.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.code !== undefined ? { code: data.code } : {}),
        ...(data.billingEmail !== undefined ? { billingEmail: data.billingEmail } : {}),
        subscriptionMonths: months,
        subscriptionStartsAt: startsAt,
        subscriptionEndsAt,
        isActive,
      },
    });
    res.json(enrichTenant(tenant));
  } catch (err) {
    next(err);
  }
});

tenantsRouter.post('/:id/renew', requirePermission('tenants'), async (req, res, next) => {
  try {
    if (!isSuperAdmin(req.user!.role)) {
      return res.status(403).json({ error: 'Only super-admin can renew tenants' });
    }
    const months = z.coerce.number().int().min(1).max(120).parse(req.body.subscriptionMonths ?? 12);
    const startsAt = new Date();
    const sub = buildSubscriptionData(months, startsAt);
    const tenant = await prisma.tenant.update({
      where: { id: paramId(req) },
      data: { isActive: true, ...sub },
    });
    res.json(enrichTenant(tenant));
  } catch (err) {
    next(err);
  }
});

tenantsRouter.delete('/:id', requirePermission('tenants'), async (req, res, next) => {
  try {
    if (!isSuperAdmin(req.user!.role)) {
      return res.status(403).json({ error: 'Only super-admin can delete tenants' });
    }
    const id = paramId(req);
    const users = await prisma.user.count({ where: { tenantId: id } });
    if (users > 0) {
      return res.status(409).json({ error: 'Tenant has assigned users — reassign or remove them first' });
    }
    await prisma.tenant.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});
