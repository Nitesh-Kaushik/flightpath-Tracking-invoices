import type { Prisma } from '@flipkart/database';
import { prisma } from '@flipkart/database';

export async function findCoupons(where: Prisma.CouponWhereInput, include?: Prisma.CouponInclude) {
  return prisma.coupon.findMany({
    where,
    include,
    orderBy: { createdAt: 'desc' },
  });
}

export async function findCouponsForExport(where: Prisma.CouponWhereInput) {
  return prisma.coupon.findMany({
    where,
    include: { account: { select: { email: true, superCoinBalance: true } } },
  });
}

export async function findCoupon(where: Prisma.CouponWhereInput) {
  return prisma.coupon.findFirst({ where });
}

export async function createCoupon(data: { coupon: string; accountId: string }, include?: object) {
  return prisma.coupon.create({
    data,
    include: include as Parameters<typeof prisma.coupon.create>[0]['include'],
  });
}

export async function deactivateCoupon(id: string) {
  return prisma.coupon.update({ where: { id }, data: { isActive: false } });
}

export async function upsertCoupon(coupon: string, accountId: string) {
  return prisma.coupon.upsert({
    where: { coupon_accountId: { coupon, accountId } },
    create: { coupon, accountId },
    update: { isActive: true },
  });
}

export async function findAccountByIdScoped(id: string, where: object) {
  return prisma.account.findFirst({ where: { id, ...where } });
}

export async function findAccountByEmailScoped(email: string, where: object) {
  return prisma.account.findFirst({ where: { email, ...where } });
}

export async function findAccountsWithActiveCoupons(where: object) {
  return prisma.account.findMany({
    where: {
      ...where,
      coupons: { some: { isActive: true } },
    },
    select: { id: true },
  });
}
