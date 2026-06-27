import { Router } from 'express';
import { z } from 'zod';
import { PaymentOption, prisma } from '@flipkart/database';
import { otpSessionManager } from '@flipkart/automation';
import { orderQueue } from '../queues/order-queue';
import { broadcastOrderStatus } from '../socket';
import { requirePermission } from '../middleware/auth';
import { paramId } from '../lib/params';
import { assignOwnerId, ownerScope } from '../lib/rbac';
import { assertOwnsRecord } from '../lib/ownership';

export const orderRunsRouter = Router();

const CreateOrderRunSchema = z.object({
  productUrl: z.string().url(),
  quantity: z.number().int().min(1).default(1),
  repeatCount: z.number().int().min(1).default(1),
  totalPrice: z.number().positive(),
  accountEmails: z.array(z.string().email()).min(1),
  paymentOption: z.nativeEnum(PaymentOption),
  superCoin: z.boolean().default(false),
  superCoinOffer: z.boolean().default(false),
  latestDeliveryDate: z.string().datetime().optional(),
  addressFullName: z.string().min(1),
  addressMobile: z.string().min(10),
  pinCode: z.string().length(6),
  locality: z.string().min(1),
  fullAddress: z.string().min(1),
  cardId: z.string().cuid().optional(),
  giftCardId: z.string().cuid().optional(),
});

orderRunsRouter.get('/', requirePermission('processingOrders'), async (req, res, next) => {
  try {
    const runs = await prisma.orderRun.findMany({
      where: ownerScope(req.user!),
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        card: { select: { id: true, bank: true, cardName: true } },
        giftCard: { select: { id: true } },
        accounts: { include: { account: { select: { email: true, status: true } } } },
      },
    });
    res.json(runs);
  } catch (err) {
    next(err);
  }
});

orderRunsRouter.post('/', requirePermission('checkout'), async (req, res, next) => {
  try {
    const data = CreateOrderRunSchema.parse(req.body);

    const accounts = await prisma.account.findMany({
      where: { email: { in: data.accountEmails }, ...ownerScope(req.user!) },
    });

    if (accounts.length !== data.accountEmails.length) {
      return res.status(400).json({ error: 'One or more account emails not found' });
    }

    if (data.cardId) {
      const card = await prisma.card.findFirst({
        where: { id: data.cardId, ...ownerScope(req.user!) },
      });
      if (!card) return res.status(400).json({ error: 'Card not found' });
    }
    if (data.giftCardId) {
      const gift = await prisma.giftCard.findFirst({
        where: { id: data.giftCardId, ...ownerScope(req.user!) },
      });
      if (!gift) return res.status(400).json({ error: 'Gift card not found' });
    }

    const run = await prisma.orderRun.create({
      data: {
        ownerId: assignOwnerId(req.user!),
        productUrl: data.productUrl,
        quantity: data.quantity,
        repeatCount: data.repeatCount,
        totalPrice: data.totalPrice,
        accountEmails: data.accountEmails,
        paymentOption: data.paymentOption,
        superCoin: data.superCoin,
        superCoinOffer: data.superCoinOffer,
        latestDeliveryDate: data.latestDeliveryDate ? new Date(data.latestDeliveryDate) : null,
        addressFullName: data.addressFullName,
        addressMobile: data.addressMobile,
        pinCode: data.pinCode,
        locality: data.locality,
        fullAddress: data.fullAddress,
        cardId: data.paymentOption === PaymentOption.Card ? data.cardId : null,
        giftCardId: data.paymentOption === PaymentOption.GiftCard ? data.giftCardId : null,
        accounts: {
          create: accounts.map((a, i) => ({ accountId: a.id, sortOrder: i })),
        },
      },
    });

    const job = await orderQueue.add('execute-order', { runId: run.id }, { jobId: run.id });
    await prisma.orderRun.update({ where: { id: run.id }, data: { jobId: job.id } });

    broadcastOrderStatus(run.id, 'Queued');
    res.status(201).json(run);
  } catch (err) {
    next(err);
  }
});

orderRunsRouter.post('/:id/otp/manual', requirePermission('processingOrders'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!(await assertOwnsRecord(req.user!, 'orderRun', id, res))) return;

    const { sessionId, otp } = z
      .object({ sessionId: z.string().cuid(), otp: z.string().regex(/^\d{6}$/) })
      .parse(req.body);

    await otpSessionManager.resolveManualOtp(sessionId, otp);
    res.json({ success: true, message: 'Manual OTP submitted — worker resumed' });
  } catch (err) {
    next(err);
  }
});

orderRunsRouter.post('/:id/retry', requirePermission('processingOrders'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!(await assertOwnsRecord(req.user!, 'orderRun', id, res))) return;

    const run = await prisma.orderRun.findUnique({ where: { id } });
    if (!run) return res.status(404).json({ error: 'Run not found' });

    await orderQueue.add('execute-order', { runId: run.id }, { jobId: `${run.id}-retry-${Date.now()}` });
    broadcastOrderStatus(run.id, 'Queued');
    res.json({ queued: true });
  } catch (err) {
    next(err);
  }
});
