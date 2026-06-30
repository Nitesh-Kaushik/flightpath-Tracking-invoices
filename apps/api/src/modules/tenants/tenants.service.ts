import type { AuthUser } from '../../shared/auth/jwt';
import { isSuperAdmin } from '../../shared/services/rbac';
import {
  buildSubscriptionData,
  computeSubscriptionEndsAt,
  isSubscriptionActive,
  resolveSubscriptionEndsAt,
  subscriptionDaysRemaining,
  type TenantSubscriptionFields,
} from '../../shared/services/tenant-subscription';
import { TenantSchema, RenewSchema } from './tenants.validators';
import * as tenantsRepo from './tenants.repository';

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

export async function listTenants() {
  await tenantsRepo.deactivateExpiredTenants();
  const tenants = await tenantsRepo.findAllTenants();
  return tenants.map(enrichTenant);
}

export async function createTenant(user: AuthUser, body: unknown) {
  if (!isSuperAdmin(user.role)) {
    return { status: 403 as const, body: { error: 'Only super-admin can create tenants' } };
  }
  const data = TenantSchema.parse(body);
  const months = data.subscriptionMonths ?? 12;
  const startsAt = data.subscriptionStartsAt ?? new Date();
  const sub = buildSubscriptionData(months, startsAt);
  const tenant = await tenantsRepo.createTenant({
    name: data.name,
    code: data.code,
    billingEmail: data.billingEmail ?? null,
    isActive: data.isActive ?? true,
    ...sub,
  });
  return { status: 201 as const, body: enrichTenant(tenant) };
}

export async function updateTenant(user: AuthUser, id: string, body: unknown) {
  if (!isSuperAdmin(user.role)) {
    return { status: 403 as const, body: { error: 'Only super-admin can update tenants' } };
  }
  const data = TenantSchema.partial().parse(body);
  const existing = await tenantsRepo.findTenantById(id);
  if (!existing) return { status: 404 as const, body: { error: 'Tenant not found' } };

  const months = data.subscriptionMonths ?? existing.subscriptionMonths;
  const startsAt = data.subscriptionStartsAt ?? existing.subscriptionStartsAt;
  const subscriptionEndsAt = computeSubscriptionEndsAt(startsAt, months);
  const now = new Date();
  const isActive =
    data.isActive !== undefined
      ? data.isActive && subscriptionEndsAt > now
      : existing.isActive && subscriptionEndsAt > now;

  const tenant = await tenantsRepo.updateTenant(existing.id, {
    ...(data.name !== undefined ? { name: data.name } : {}),
    ...(data.code !== undefined ? { code: data.code } : {}),
    ...(data.billingEmail !== undefined ? { billingEmail: data.billingEmail } : {}),
    subscriptionMonths: months,
    subscriptionStartsAt: startsAt,
    subscriptionEndsAt,
    isActive,
  });
  return { status: 200 as const, body: enrichTenant(tenant) };
}

export async function renewTenant(user: AuthUser, id: string, body: unknown) {
  if (!isSuperAdmin(user.role)) {
    return { status: 403 as const, body: { error: 'Only super-admin can renew tenants' } };
  }
  const months = RenewSchema.parse((body as { subscriptionMonths?: unknown }).subscriptionMonths ?? 12);
  const startsAt = new Date();
  const sub = buildSubscriptionData(months, startsAt);
  const tenant = await tenantsRepo.renewTenant(id, sub);
  return { status: 200 as const, body: enrichTenant(tenant) };
}

export async function deleteTenant(user: AuthUser, id: string) {
  if (!isSuperAdmin(user.role)) {
    return { status: 403 as const, body: { error: 'Only super-admin can delete tenants' } };
  }
  const users = await tenantsRepo.countUsersByTenant(id);
  if (users > 0) {
    return { status: 409 as const, body: { error: 'Tenant has assigned users — reassign or remove them first' } };
  }
  await tenantsRepo.deleteTenant(id);
  return { status: 200 as const, body: { deleted: true } };
}
