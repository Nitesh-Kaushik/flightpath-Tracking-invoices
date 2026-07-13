import { OrderRunStatus, PaymentOption, prisma } from '@flipkart/database';
import { orderQueue } from '../jobs/queues/order-queue';
import { runOrderRunInline } from '../jobs/order-run-processor';
import { isRedisAvailable } from '../shared/redis-health';
import { broadcastOrderStatus } from '../socket';

export type CreateOrderRunInput = {
  productUrl: string;
  quantity: number;
  repeatCount: number;
  totalPrice: number;
  accountEmails: string[];
  paymentOption: PaymentOption;
  superCoin: boolean;
  superCoinOffer: boolean;
  applyBankOffers: boolean;
  bankName?: string;
  latestDeliveryDate?: string;
  addressFullName: string;
  addressMobile: string;
  pinCode: string;
  addressState: string;
  addressCity: string;
  locality: string;
  fullAddress: string;
  gstNumber?: string;
  gstBusinessName?: string;
  productVariant?: string;
  productColor?: string;
  couponCode?: string;
  cardId?: string;
  giftCardId?: string;
};

const RUNNABLE_STATUSES: OrderRunStatus[] = [
  OrderRunStatus.Pending,
  OrderRunStatus.Failed,
  OrderRunStatus.ConstraintFailed,
  OrderRunStatus.CaptchaBlocked,
  OrderRunStatus.ManualIntervention,
  OrderRunStatus.Cancelled,
];

export async function createOrderRun(
  data: CreateOrderRunInput,
  ownerId: string | null,
  scope: Record<string, unknown>,
): Promise<{ id: string }> {
  const accounts = await prisma.account.findMany({
    where: { email: { in: data.accountEmails }, ...scope },
  });

  if (accounts.length !== data.accountEmails.length) {
    throw new Error('One or more account emails not found');
  }

  if (data.cardId) {
    const card = await prisma.card.findFirst({ where: { id: data.cardId, ...scope } });
    if (!card) throw new Error('Card not found');
  }
  if (data.giftCardId) {
    const gift = await prisma.giftCard.findFirst({ where: { id: data.giftCardId, ...scope } });
    if (!gift) throw new Error('Gift card not found');
  }

  const run = await prisma.orderRun.create({
    data: {
      ownerId,
      status: OrderRunStatus.Pending,
      productUrl: data.productUrl,
      quantity: data.quantity,
      repeatCount: data.repeatCount,
      totalPrice: data.totalPrice,
      accountEmails: data.accountEmails,
      paymentOption: data.paymentOption,
      superCoin: data.superCoin,
      superCoinOffer: data.superCoinOffer,
      applyBankOffers: data.applyBankOffers,
      bankName: data.bankName?.trim() || null,
      latestDeliveryDate: data.latestDeliveryDate ? new Date(data.latestDeliveryDate) : null,
      addressFullName: data.addressFullName,
      addressMobile: data.addressMobile,
      pinCode: data.pinCode,
      addressState: data.addressState,
      addressCity: data.addressCity,
      locality: data.locality,
      fullAddress: data.fullAddress,
      gstNumber: data.gstNumber?.trim() || null,
      gstBusinessName: data.gstBusinessName?.trim() || null,
      productVariant: data.productVariant?.trim() || null,
      productColor: data.productColor?.trim() || null,
      couponCode: data.couponCode?.trim() || null,
      cardId: data.paymentOption === PaymentOption.Card ? data.cardId : null,
      giftCardId: data.paymentOption === PaymentOption.GiftCard ? data.giftCardId : null,
      accounts: {
        create: accounts.map((a, i) => ({ accountId: a.id, sortOrder: i })),
      },
    },
  });

  broadcastOrderStatus(run.id, OrderRunStatus.Pending);
  return run;
}

/** Queue a pending/failed order for Playwright execution (manual start from Processing Orders). */
export async function queueOrderRun(runId: string): Promise<void> {
  const run = await prisma.orderRun.findUnique({ where: { id: runId } });
  if (!run) throw new Error('Order run not found');

  if (!RUNNABLE_STATUSES.includes(run.status)) {
    throw new Error(`Cannot run order in status ${run.status}`);
  }

  await prisma.orderRun.update({
    where: { id: runId },
    data: {
      status: OrderRunStatus.Queued,
      errorMessage: null,
      currentIteration: 0,
      flipkartOrderId: null,
      cartTotal: null,
      estimatedDelivery: null,
    },
  });

  broadcastOrderStatus(runId, OrderRunStatus.Queued);

  const redisOk = await isRedisAvailable();
  if (redisOk) {
    try {
      const job = await orderQueue.add('execute-order', { runId }, { jobId: `${runId}-${Date.now()}` });
      await prisma.orderRun.update({ where: { id: runId }, data: { jobId: job.id } });
      return;
    } catch (err) {
      console.warn('[order-run] BullMQ enqueue failed — running inline:', err);
    }
  } else {
    console.warn('[order-run] Redis unavailable — starting checkout bot inline (Chrome will open directly)');
  }

  runOrderRunInline(runId);
}

/** @deprecated Use createOrderRun — kept for backwards compatibility in tests */
export async function createAndQueueOrderRun(
  data: CreateOrderRunInput,
  ownerId: string | null,
  scope: Record<string, unknown>,
): Promise<{ id: string }> {
  const run = await createOrderRun(data, ownerId, scope);
  await queueOrderRun(run.id);
  return run;
}

export function parseCsvOrderRow(row: Record<string, unknown>): CreateOrderRunInput {
  const str = (key: string) => String(row[key] ?? '').trim();
  const emailsRaw = str('account_emails') || str('accountEmails');
  const accountEmails = emailsRaw.split(/[;,]/).map((e) => e.trim()).filter(Boolean);
  const paymentRaw = str('payment_option') || str('paymentOption') || 'COD';
  const paymentOption =
    paymentRaw === 'Card' || paymentRaw === 'GiftCard'
      ? (paymentRaw as PaymentOption)
      : PaymentOption.COD;

  return {
    productUrl: str('product_url') || str('productUrl'),
    quantity: Number(row.quantity ?? 1),
    repeatCount: Number(row.repeat_count ?? row.repeatCount ?? 1),
    totalPrice: Number(row.total_price ?? row.totalPrice),
    accountEmails,
    paymentOption,
    superCoin: ['true', '1', 'yes'].includes(str('super_coin').toLowerCase()),
    superCoinOffer: ['true', '1', 'yes'].includes(str('super_coin_offer').toLowerCase()),
    applyBankOffers: ['true', '1', 'yes'].includes(str('apply_bank_offers').toLowerCase()),
    bankName: str('bank_name') || str('bankName') || undefined,
    latestDeliveryDate: str('latest_delivery_date')
      ? new Date(str('latest_delivery_date')).toISOString()
      : undefined,
    addressFullName: str('address_full_name') || str('addressFullName'),
    addressMobile: str('address_mobile') || str('addressMobile'),
    pinCode: str('pin_code') || str('pinCode'),
    addressState: str('address_state') || str('addressState'),
    addressCity: str('address_city') || str('addressCity'),
    locality: str('locality'),
    fullAddress: str('full_address') || str('fullAddress'),
    gstNumber: str('gst_number') || str('gstNumber') || undefined,
    gstBusinessName: str('gst_business_name') || str('gstBusinessName') || undefined,
    productVariant: str('product_variant') || str('productVariant') || undefined,
    productColor: str('product_color') || str('productColor') || undefined,
    couponCode: str('coupon_code') || str('couponCode') || undefined,
    cardId: str('card_id') || str('cardId') || undefined,
    giftCardId: str('gift_card_id') || str('giftCardId') || undefined,
  };
}
