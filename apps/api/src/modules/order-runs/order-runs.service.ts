import type { Response } from 'express';
import { ZodError } from 'zod';
import { OtpSessionStatus, OrderRunStatus, prisma } from '@flipkart/database';
import { otpSessionManager, bankOfferSessionManager } from '@flipkart/automation';
import type { AuthUser } from '../../shared/auth/jwt';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import { assertOwnsRecord } from '../../shared/services/ownership';
import {
  createOrderRun as persistOrderRun,
  parseCsvOrderRow,
  queueOrderRun,
} from '../../lib/order-run-create';
import { isRedisAvailable } from '../../shared/redis-health';
import {
  CreateOrderRunSchema,
  ImportOrderRunsSchema,
  ManualOtpSchema,
  RunBatchSchema,
  BankOfferSelectSchema,
} from './order-runs.validators';
import * as orderRunsRepo from './order-runs.repository';
import * as desktopService from '../desktop/desktop.service';

function formatZodError(err: ZodError): string {
  return err.errors.map((e) => `${e.path.join('.') || 'field'}: ${e.message}`).join('; ');
}

export async function listOrderRuns(user: AuthUser) {
  const scope = ownerScope(user);
  const redisOk = await isRedisAvailable();
  const stuckCutoff = new Date(Date.now() - (redisOk ? 3 * 60 * 1000 : 30 * 1000));

  await prisma.orderRun
    .updateMany({
      where: {
        ...scope,
        status: OrderRunStatus.Queued,
        updatedAt: { lt: stuckCutoff },
      },
      data: {
        status: OrderRunStatus.Pending,
        errorMessage: redisOk
          ? 'Worker did not start — click Run again'
          : 'Queue offline — click Run again (bot starts directly)',
      },
    })
    .catch(() => {});
  return orderRunsRepo.findOrderRuns(scope);
}

export async function createOrderRun(user: AuthUser, body: unknown) {
  const data = CreateOrderRunSchema.parse(body);
  const scope = ownerScope(user);

  const run = await persistOrderRun(
    {
      ...data,
      gstNumber: data.gstNumber?.trim() || undefined,
      gstBusinessName: data.gstBusinessName?.trim() || undefined,
      productVariant: data.productVariant?.trim() || undefined,
      productColor: data.productColor?.trim() || undefined,
      couponCode: data.couponCode?.trim() || undefined,
      bankName: data.bankName?.trim() || undefined,
    },
    assignOwnerId(user),
    scope,
  );

  return { status: 201 as const, body: run };
}

export async function importOrderRuns(user: AuthUser, body: unknown) {
  const rows = ImportOrderRunsSchema.parse(body);
  const scope = ownerScope(user);
  const ownerId = assignOwnerId(user);
  const results: { id: string }[] = [];
  const errors: { row: number; error: string }[] = [];

  for (let i = 0; i < rows.length; i++) {
    try {
      const parsed = parseCsvOrderRow(rows[i]);
      CreateOrderRunSchema.parse(parsed);
      const run = await persistOrderRun(parsed, ownerId, scope);
      results.push(run);
    } catch (err) {
      errors.push({
        row: i + 1,
        error: err instanceof Error ? err.message : 'Invalid row',
      });
    }
  }

  return { status: 201 as const, body: { created: results.length, runIds: results.map((r) => r.id), errors } };
}

export async function runBatchOrderRuns(user: AuthUser, body: unknown) {
  const { runIds } = RunBatchSchema.parse(body);
  const scope = ownerScope(user);
  const queued: string[] = [];
  const errors: { id: string; error: string }[] = [];
  const agentMode = !desktopService.shouldRunAutomationOnServer();

  for (const id of runIds) {
    const run = await prisma.orderRun.findFirst({ where: { id, ...scope } });
    if (!run) {
      errors.push({ id, error: 'Run not found' });
      continue;
    }
    try {
      if (agentMode) {
        await desktopService.enqueueDesktopJob(user, {
          action: 'CHECKOUT',
          accountIds: [],
          payload: { orderRunId: id },
        });
      } else {
        await queueOrderRun(id);
      }
      queued.push(id);
    } catch (err) {
      errors.push({ id, error: err instanceof Error ? err.message : 'Queue failed' });
    }
  }

  return {
    status: 200 as const,
    body: { queued: queued.length, runIds: queued, errors, mode: agentMode ? 'agent' : 'server' },
  };
}

export async function getPendingOtp(user: AuthUser, id: string, res: Response) {
  if (!(await assertOwnsRecord(user, 'orderRun', id, res))) return null;

  const session = await prisma.otpSession.findFirst({
    where: {
      orderRunId: id,
      status: OtpSessionStatus.Pending,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true, accountEmail: true, expiresAt: true },
  });

  return { status: 200 as const, body: { session } };
}

export async function submitManualOtp(user: AuthUser, id: string, body: unknown, res: Response) {
  if (!(await assertOwnsRecord(user, 'orderRun', id, res))) return null;

  const { sessionId, otp } = ManualOtpSchema.parse(body);

  await otpSessionManager.resolveManualOtp(sessionId, otp);
  return { status: 200 as const, body: { success: true, message: 'Manual OTP submitted — worker resumed' } };
}

export async function runOrderRun(user: AuthUser, id: string, res: Response) {
  if (!(await assertOwnsRecord(user, 'orderRun', id, res))) return null;

  const run = await orderRunsRepo.findOrderRunById(id);
  if (!run) return { status: 404 as const, body: { error: 'Run not found' } };

  // EXE/VPS: Chrome on operator PC via desktop-agent; local PULL-AND-RUN uses BullMQ/inline.
  if (!desktopService.shouldRunAutomationOnServer()) {
    await desktopService.enqueueDesktopJob(user, {
      action: 'CHECKOUT',
      accountIds: [],
      payload: { orderRunId: run.id },
    });
    return {
      status: 200 as const,
      body: {
        queued: true,
        mode: 'agent',
        message: 'Checkout queued for local agent — Chrome opens on your PC; status syncs to server.',
      },
    };
  }

  try {
    await queueOrderRun(id);
    return { status: 200 as const, body: { queued: true, mode: 'server' } };
  } catch (err) {
    return {
      status: 400 as const,
      body: { error: err instanceof Error ? err.message : 'Queue failed' },
    };
  }
}

export async function getPendingBankOffers(user: AuthUser, id: string, res: Response) {
  if (!(await assertOwnsRecord(user, 'orderRun', id, res))) return null;

  const offers = bankOfferSessionManager.getPending(id);
  return { status: 200 as const, body: { offers } };
}

export async function selectBankOffer(user: AuthUser, id: string, body: unknown, res: Response) {
  if (!(await assertOwnsRecord(user, 'orderRun', id, res))) return null;

  const { offerIndex } = BankOfferSelectSchema.parse(body);
  const result = bankOfferSessionManager.resolveSelection(id, offerIndex);
  if (!result.success) {
    return { status: 400 as const, body: { error: result.message } };
  }
  return { status: 200 as const, body: result };
}

/** @deprecated Use runOrderRun */
export async function retryOrderRun(user: AuthUser, id: string, res: Response) {
  return runOrderRun(user, id, res);
}

export { formatZodError };
