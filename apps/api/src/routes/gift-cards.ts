import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@flipkart/database';
import { encrypt } from '@flipkart/automation';
import { requireAuth, requirePermission } from '../middleware/auth';
import { paramId } from '../lib/params';
import { sendExcel } from '../lib/export';
import { assignOwnerId, ownerScope } from '../lib/rbac';
import { assertOwnsRecord } from '../lib/ownership';

export const giftCardsRouter = Router();
giftCardsRouter.use(requireAuth);

const GiftCardSchema = z.object({
  giftCardNo: z.string().min(1),
  giftCardPassword: z.string().min(1),
  balance: z.coerce.number().optional().nullable(),
});

function maskGiftCard(row: { giftCardNoEnc: string; giftCardPasswordEnc: string; [k: string]: unknown }) {
  const { giftCardNoEnc, giftCardPasswordEnc, ...safe } = row;
  return { ...safe, giftCardNo: '****', giftCardPassword: '****' };
}

giftCardsRouter.get('/', requirePermission('giftCards'), async (req, res, next) => {
  try {
    const cards = await prisma.giftCard.findMany({
      where: { isActive: true, ...ownerScope(req.user!) },
      orderBy: { createdAt: 'desc' },
    });
    res.json(cards.map(maskGiftCard));
  } catch (err) {
    next(err);
  }
});

giftCardsRouter.get('/export', requirePermission('giftCards'), async (req, res, next) => {
  try {
    const cards = await prisma.giftCard.findMany({ where: ownerScope(req.user!) });
    sendExcel(
      res,
      cards.map(() => ({ gift_card_no: 'ENCRYPTED', gift_card_password: 'ENCRYPTED' })),
      'gift-cards-export.xlsx',
    );
  } catch (err) {
    next(err);
  }
});

giftCardsRouter.post('/', requirePermission('giftCards'), async (req, res, next) => {
  try {
    const data = GiftCardSchema.parse(req.body);
    const card = await prisma.giftCard.create({
      data: {
        ownerId: assignOwnerId(req.user!),
        giftCardNoEnc: encrypt(data.giftCardNo),
        giftCardPasswordEnc: encrypt(data.giftCardPassword),
        balance: data.balance ?? undefined,
      },
    });
    res.status(201).json(maskGiftCard(card));
  } catch (err) {
    next(err);
  }
});

giftCardsRouter.delete('/:id', requirePermission('giftCards'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!(await assertOwnsRecord(req.user!, 'giftCard', id, res))) return;
    await prisma.giftCard.update({ where: { id }, data: { isActive: false } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

giftCardsRouter.post('/import', requirePermission('giftCards'), async (req, res, next) => {
  try {
    const rows = z
      .array(
        z.object({
          giftCardNo: z.string().optional(),
          giftCardPassword: z.string().optional(),
          gift_card_no: z.string().optional(),
          gift_card_password: z.string().optional(),
          password: z.string().optional(),
          balance: z.union([z.string(), z.number()]).optional(),
        }).transform((r) => ({
          giftCardNo: r.giftCardNo ?? r.gift_card_no ?? '',
          giftCardPassword: r.giftCardPassword ?? r.gift_card_password ?? r.password ?? '',
          balance: r.balance != null ? Number(r.balance) : undefined,
        })),
      )
      .parse(req.body);

    const valid = rows.filter((r) => r.giftCardNo && r.giftCardPassword);
    const ownerId = assignOwnerId(req.user!);
    const results = await prisma.$transaction(
      valid.map((row) =>
        prisma.giftCard.create({
          data: {
            ownerId,
            giftCardNoEnc: encrypt(row.giftCardNo),
            giftCardPasswordEnc: encrypt(row.giftCardPassword),
            balance: row.balance ?? undefined,
          },
        }),
      ),
    );
    res.json({ imported: results.length });
  } catch (err) {
    next(err);
  }
});
