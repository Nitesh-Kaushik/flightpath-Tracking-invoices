/** Subscription window helpers for Tenant records. */

export function computeSubscriptionEndsAt(startsAt: Date, months: number): Date {
  const end = new Date(startsAt);
  end.setMonth(end.getMonth() + months);
  return end;
}

export type TenantSubscriptionFields = {
  isActive: boolean;
  subscriptionMonths: number;
  subscriptionStartsAt: Date;
  subscriptionEndsAt: Date | null;
};

export function resolveSubscriptionEndsAt(tenant: TenantSubscriptionFields): Date {
  if (tenant.subscriptionEndsAt) return tenant.subscriptionEndsAt;
  return computeSubscriptionEndsAt(tenant.subscriptionStartsAt, tenant.subscriptionMonths);
}

export function isSubscriptionActive(tenant: TenantSubscriptionFields, now = new Date()): boolean {
  if (!tenant.isActive) return false;
  return now < resolveSubscriptionEndsAt(tenant);
}

export function subscriptionDaysRemaining(tenant: TenantSubscriptionFields, now = new Date()): number {
  const ms = resolveSubscriptionEndsAt(tenant).getTime() - now.getTime();
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

export function buildSubscriptionData(
  months: number,
  startsAt: Date = new Date(),
): Pick<TenantSubscriptionFields, 'subscriptionMonths' | 'subscriptionStartsAt' | 'subscriptionEndsAt'> {
  return {
    subscriptionMonths: months,
    subscriptionStartsAt: startsAt,
    subscriptionEndsAt: computeSubscriptionEndsAt(startsAt, months),
  };
}
