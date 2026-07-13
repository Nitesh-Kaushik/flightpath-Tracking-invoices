import type { Response } from 'express';
import { PaymentOption } from '@flipkart/database';
import { otpSessionManager } from '@flipkart/automation';
import type { AuthUser } from '../../shared/auth/jwt';
import { orderQueue } from '../../jobs/queues/order-queue';
import { broadcastOrderStatus } from '../../socket';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import { assertOwnsRecord } from '../../shared/services/ownership';
import { CreateOrderRunSchema, ManualOtpSchema } from './order-runs.validators';
import * as orderRunsRepo from './order-runs.repository';
import * as desktopService from '../desktop/desktop.service';

export async function listOrderRuns(user: AuthUser) {
  return orderRunsRepo.findOrderRuns(ownerScope(user));
}

export async function createOrderRun(user: AuthUser, body: unknown) {
  const data = CreateOrderRunSchema.parse(body);

  const accounts = await orderRunsRepo.findAccountsByEmails(data.accountEmails, ownerScope(user));

  if (accounts.length !== data.accountEmails.length) {
    return { status: 400 as const, body: { error: 'One or more account emails not found' } };
  }

  if (data.cardId) {
    const card = await orderRunsRepo.findCard(data.cardId, ownerScope(user));
    if (!card) return { status: 400 as const, body: { error: 'Card not found' } };
  }
  if (data.giftCardId) {
    const gift = await orderRunsRepo.findGiftCard(data.giftCardId, ownerScope(user));
    if (!gift) return { status: 400 as const, body: { error: 'Gift card not found' } };
  }

  const run = await orderRunsRepo.createOrderRun({
    ownerId: assignOwnerId(user),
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
  });

  if (!desktopService.shouldRunAutomationOnServer()) {
    const deskJob = await desktopService.enqueueDesktopJob(user, {
      action: 'CHECKOUT',
      accountIds: accounts.map((a) => a.id),
      payload: { orderRunId: run.id },
    });
    await orderRunsRepo.updateOrderRunJobId(run.id, deskJob.id);
    broadcastOrderStatus(run.id, 'Queued');
    return {
      status: 201 as const,
      body: {
        ...run,
        mode: 'agent',
        message: 'Checkout queued for local agent — Chrome opens on your PC; status syncs to server.',
      },
    };
  }

  const job = await orderQueue.add('execute-order', { runId: run.id }, { jobId: run.id });
  await orderRunsRepo.updateOrderRunJobId(run.id, job.id!);

  broadcastOrderStatus(run.id, 'Queued');
  return { status: 201 as const, body: run };
}

export async function submitManualOtp(user: AuthUser, id: string, body: unknown, res: Response) {
  if (!(await assertOwnsRecord(user, 'orderRun', id, res))) return null;

  const { sessionId, otp } = ManualOtpSchema.parse(body);

  await otpSessionManager.resolveManualOtp(sessionId, otp);
  return { status: 200 as const, body: { success: true, message: 'Manual OTP submitted — worker resumed' } };
}

export async function retryOrderRun(user: AuthUser, id: string, res: Response) {
  if (!(await assertOwnsRecord(user, 'orderRun', id, res))) return null;

  const run = await orderRunsRepo.findOrderRunById(id);
  if (!run) return { status: 404 as const, body: { error: 'Run not found' } };

  if (!desktopService.shouldRunAutomationOnServer()) {
    await desktopService.enqueueDesktopJob(user, {
      action: 'CHECKOUT',
      accountIds: [],
      payload: { orderRunId: run.id },
    });
    broadcastOrderStatus(run.id, 'Queued');
    return {
      status: 200 as const,
      body: { queued: true, mode: 'agent', message: 'Retry queued for local agent' },
    };
  }

  await orderQueue.add('execute-order', { runId: run.id }, { jobId: `${run.id}-retry-${Date.now()}` });
  broadcastOrderStatus(run.id, 'Queued');
  return { status: 200 as const, body: { queued: true, mode: 'server' } };
}
