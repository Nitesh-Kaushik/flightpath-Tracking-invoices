import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@flipkart/database';
import { encrypt } from '@flipkart/automation';
import { requireAuth, requirePermission } from '../middleware/auth';
import { paramId } from '../lib/params';
import { sendExcel } from '../lib/export';
import { assignOwnerId, ownerScope } from '../lib/rbac';
import { assertOwnsRecord } from '../lib/ownership';

export const cardsRouter = Router();
cardsRouter.use(requireAuth);

const CardSchema = z.object({
  bank: z.string().min(1),
  cardName: z.string().min(1),
  cardType: z.string().min(1),
  cardNo: z.string().min(12),
  validThru: z.string().min(4),
  cvv: z.string().min(3),
  cardPassword: z.string().optional(),
  mobileNo: z.string().optional(),
  corpId: z.string().optional(),
  employeeId: z.string().optional(),
});

function maskCard(row: { cardNoEnc: string; validThruEnc: string; cvvEnc: string; cardPasswordEnc?: string | null; [k: string]: unknown }) {
  const { cardNoEnc, validThruEnc, cvvEnc, cardPasswordEnc, ...safe } = row;
  return { ...safe, cardNo: '****', validThru: '**/**', cvv: '***' };
}

cardsRouter.get('/', requirePermission('cards'), async (req, res, next) => {
  try {
    const cards = await prisma.card.findMany({
      where: { isActive: true, ...ownerScope(req.user!) },
      orderBy: { createdAt: 'desc' },
    });
    res.json(cards.map(maskCard));
  } catch (err) {
    next(err);
  }
});

cardsRouter.get('/export', requirePermission('cards'), async (req, res, next) => {
  try {
    const cards = await prisma.card.findMany({
      where: ownerScope(req.user!),
      orderBy: { bank: 'asc' },
    });
    sendExcel(
      res,
      cards.map((c) => ({
        bank: c.bank,
        card_name: c.cardName,
        card_type: c.cardType,
        card_no: 'ENCRYPTED',
        valid_thru: 'ENCRYPTED',
        cvv: 'ENCRYPTED',
        mobile_no: c.mobileNo,
        corp_id: c.corpId,
        employee_id: c.employeeId,
      })),
      'cards-export.xlsx',
    );
  } catch (err) {
    next(err);
  }
});

cardsRouter.post('/', requirePermission('cards'), async (req, res, next) => {
  try {
    const data = CardSchema.parse(req.body);
    const card = await prisma.card.create({
      data: {
        ownerId: assignOwnerId(req.user!),
        bank: data.bank,
        cardName: data.cardName,
        cardType: data.cardType,
        cardNoEnc: encrypt(data.cardNo),
        validThruEnc: encrypt(data.validThru),
        cvvEnc: encrypt(data.cvv),
        cardPasswordEnc: data.cardPassword ? encrypt(data.cardPassword) : null,
        mobileNo: data.mobileNo,
        corpId: data.corpId,
        employeeId: data.employeeId,
      },
    });
    res.status(201).json(maskCard(card));
  } catch (err) {
    next(err);
  }
});

cardsRouter.patch('/:id', requirePermission('cards'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!(await assertOwnsRecord(req.user!, 'card', id, res))) return;
    const data = CardSchema.partial().parse(req.body);
    const update: Record<string, unknown> = { ...data };
    if (data.cardNo) update.cardNoEnc = encrypt(data.cardNo);
    if (data.validThru) update.validThruEnc = encrypt(data.validThru);
    if (data.cvv) update.cvvEnc = encrypt(data.cvv);
    if (data.cardPassword) update.cardPasswordEnc = encrypt(data.cardPassword);
    delete update.cardNo;
    delete update.validThru;
    delete update.cvv;
    delete update.cardPassword;

    const card = await prisma.card.update({ where: { id }, data: update });
    res.json(maskCard(card));
  } catch (err) {
    next(err);
  }
});

cardsRouter.delete('/:id', requirePermission('cards'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!(await assertOwnsRecord(req.user!, 'card', id, res))) return;
    await prisma.card.update({ where: { id }, data: { isActive: false } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

cardsRouter.post('/import', requirePermission('cards'), async (req, res, next) => {
  try {
    const rows = z.array(CardSchema).parse(req.body);
    const ownerId = assignOwnerId(req.user!);
    const results = await prisma.$transaction(
      rows.map((row) =>
        prisma.card.create({
          data: {
            ownerId,
            bank: row.bank,
            cardName: row.cardName,
            cardType: row.cardType,
            cardNoEnc: encrypt(row.cardNo),
            validThruEnc: encrypt(row.validThru),
            cvvEnc: encrypt(row.cvv),
            cardPasswordEnc: row.cardPassword ? encrypt(row.cardPassword) : null,
            mobileNo: row.mobileNo,
            corpId: row.corpId,
            employeeId: row.employeeId,
          },
        }),
      ),
    );
    res.json({ imported: results.length });
  } catch (err) {
    next(err);
  }
});
