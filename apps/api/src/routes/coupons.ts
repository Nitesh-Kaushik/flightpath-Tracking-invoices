import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@flipkart/database';
import { requireAuth, requirePermission } from '../middleware/auth';
import { paramId } from '../lib/params';
import { sendExcel } from '../lib/export';
import { ownerScope, isElevated } from '../lib/rbac';
import { enqueueSupercoinRefresh } from '../queues/supercoin-queue';

export const couponsRouter = Router();
couponsRouter.use(requireAuth);

const CouponSchema = z.object({
  coupon: z.string().min(1),
  account: z.string().email().optional(),
  accountId: z.string().cuid().optional(),
});

function accountFilter(user: Express.Request['user']) {
  const scope = ownerScope(user!);
  if (!scope.ownerId) return {};
  return { account: { ownerId: scope.ownerId } };
}

async function resolveAccountId(
  user: Express.Request['user'],
  data: { account?: string; accountId?: string },
): Promise<string | null> {
  if (data.accountId) {
    const acc = await prisma.account.findFirst({
      where: { id: data.accountId, ...ownerScope(user!) },
    });
    return acc?.id ?? null;
  }
  if (data.account) {
    const acc = await prisma.account.findFirst({
      where: { email: data.account, ...ownerScope(user!) },
    });
    return acc?.id ?? null;
  }
  return null;
}

couponsRouter.get('/', requirePermission('couponsSuperCoins'), async (req, res, next) => {
  try {
    const coupons = await prisma.coupon.findMany({
      where: { isActive: true, ...accountFilter(req.user) },
      include: { account: { select: { email: true, superCoinBalance: true, superCoinUpdatedAt: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(coupons);
  } catch (err) {
    next(err);
  }
});

couponsRouter.get('/export', requirePermission('couponsSuperCoins'), async (req, res, next) => {
  try {
    const coupons = await prisma.coupon.findMany({
      where: accountFilter(req.user),
      include: { account: { select: { email: true, superCoinBalance: true } } },
    });
    sendExcel(
      res,
      coupons.map((c) => ({
        coupon: c.coupon,
        account: c.account.email,
        super_coins: c.account.superCoinBalance ?? 0,
      })),
      'coupons-export.xlsx',
    );
  } catch (err) {
    next(err);
  }
});

couponsRouter.post('/', requirePermission('couponsSuperCoins'), async (req, res, next) => {
  try {
    const data = CouponSchema.parse(req.body);
    const accountId = await resolveAccountId(req.user, data);
    if (!accountId) return res.status(400).json({ error: 'Account not found' });

    const coupon = await prisma.coupon.create({
      data: { coupon: data.coupon, accountId },
      include: { account: { select: { email: true, superCoinBalance: true, superCoinUpdatedAt: true } } },
    });
    res.status(201).json(coupon);
  } catch (err) {
    next(err);
  }
});

couponsRouter.delete('/:id', requirePermission('couponsSuperCoins'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!isElevated(req.user!.role)) {
      const coupon = await prisma.coupon.findFirst({
        where: { id, ...accountFilter(req.user) },
      });
      if (!coupon) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
    }
    await prisma.coupon.update({ where: { id }, data: { isActive: false } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

couponsRouter.post('/import', requirePermission('couponsSuperCoins'), async (req, res, next) => {
  try {
    const rows = z
      .array(z.object({ coupon: z.string(), account: z.string().email() }))
      .parse(req.body);

    let imported = 0;
    for (const row of rows) {
      const acc = await prisma.account.findFirst({
        where: { email: row.account, ...ownerScope(req.user!) },
      });
      if (!acc) continue;
      await prisma.coupon.upsert({
        where: { coupon_accountId: { coupon: row.coupon, accountId: acc.id } },
        create: { coupon: row.coupon, accountId: acc.id },
        update: { isActive: true },
      });
      imported++;
    }
    res.json({ imported });
  } catch (err) {
    next(err);
  }
});

couponsRouter.post('/refresh-supercoins', requirePermission('couponsSuperCoins'), async (req, res, next) => {
  try {
    const scope = ownerScope(req.user!);
    const accounts = await prisma.account.findMany({
      where: {
        ...scope,
        coupons: { some: { isActive: true } },
      },
      select: { id: true },
    });

    if (!accounts.length) {
      return res.json({
        queued: 0,
        message: 'No accounts with active coupons found in your scope.',
      });
    }

    await enqueueSupercoinRefresh(
      accounts.map((a) => a.id),
      req.user!.sub,
    );

    res.json({
      queued: accounts.length,
      message: `Queued SuperCoin refresh for ${accounts.length} account(s). Balances update when the worker completes.`,
    });
  } catch (err) {
    next(err);
  }
});
