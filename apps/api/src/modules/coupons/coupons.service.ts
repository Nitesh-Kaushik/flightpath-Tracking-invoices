import type { AuthUser } from '../../shared/auth/jwt';
import { sendExcel } from '../../shared/utils/export';
import { ownerScope, isElevated } from '../../shared/services/rbac';
import { enqueueSupercoinRefresh } from '../../jobs/queues/supercoin-queue';
import { CouponSchema, ImportCouponsSchema } from './coupons.validators';
import * as couponsRepo from './coupons.repository';

const accountInclude = { account: { select: { email: true, superCoinBalance: true, superCoinUpdatedAt: true } } };

function accountFilter(user: AuthUser) {
  const scope = ownerScope(user);
  if (!scope.ownerId) return {};
  return { account: { ownerId: scope.ownerId } };
}

async function resolveAccountId(
  user: AuthUser,
  data: { account?: string; accountId?: string },
): Promise<string | null> {
  if (data.accountId) {
    const acc = await couponsRepo.findAccountByIdScoped(data.accountId, ownerScope(user));
    return acc?.id ?? null;
  }
  if (data.account) {
    const acc = await couponsRepo.findAccountByEmailScoped(data.account, ownerScope(user));
    return acc?.id ?? null;
  }
  return null;
}

export async function listCoupons(user: AuthUser) {
  return couponsRepo.findCoupons({ isActive: true, ...accountFilter(user) }, accountInclude);
}

export async function exportCoupons(user: AuthUser, res: import('express').Response) {
  const coupons = await couponsRepo.findCouponsForExport(accountFilter(user));
  sendExcel(
    res,
    coupons.map((c) => ({
      coupon: c.coupon,
      account: c.account.email,
      super_coins: c.account.superCoinBalance ?? 0,
    })),
    'coupons-export.xlsx',
  );
}

export async function createCoupon(user: AuthUser, body: unknown) {
  const data = CouponSchema.parse(body);
  const accountId = await resolveAccountId(user, data);
  if (!accountId) return { status: 400 as const, body: { error: 'Account not found' } };

  const coupon = await couponsRepo.createCoupon({ coupon: data.coupon, accountId }, accountInclude);
  return { status: 201 as const, body: coupon };
}

export async function deleteCoupon(user: AuthUser, id: string) {
  if (!isElevated(user.role)) {
    const coupon = await couponsRepo.findCoupon({ id, ...accountFilter(user) });
    if (!coupon) {
      return { status: 404 as const, body: { error: 'Not found' } };
    }
  }
  await couponsRepo.deactivateCoupon(id);
  return { status: 200 as const, body: { deleted: true } };
}

export async function importCoupons(user: AuthUser, body: unknown) {
  const rows = ImportCouponsSchema.parse(body);
  let imported = 0;
  for (const row of rows) {
    const acc = await couponsRepo.findAccountByEmailScoped(row.account, ownerScope(user));
    if (!acc) continue;
    await couponsRepo.upsertCoupon(row.coupon, acc.id);
    imported++;
  }
  return { status: 200 as const, body: { imported } };
}

export async function refreshSupercoins(user: AuthUser) {
  const scope = ownerScope(user);
  const accounts = await couponsRepo.findAccountsWithActiveCoupons(scope);

  if (!accounts.length) {
    return {
      status: 200 as const,
      body: {
        queued: 0,
        message: 'No accounts with active coupons found in your scope.',
      },
    };
  }

  await enqueueSupercoinRefresh(
    accounts.map((a) => a.id),
    user.sub,
  );

  return {
    status: 200 as const,
    body: {
      queued: accounts.length,
      message: `Queued SuperCoin refresh for ${accounts.length} account(s). Balances update when the worker completes.`,
    },
  };
}
