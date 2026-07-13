import { OrderRunStatus, prisma } from '@flipkart/database';
import { FlipkartCheckoutBot } from '@flipkart/automation';
import { broadcastOrderStatus, broadcastNotification } from '../socket';

/** Execute one order run (login → address → product → checkout). Used by BullMQ worker and inline fallback. */
export async function processOrderRunJob(runId: string): Promise<{ success: boolean; runId: string }> {
  const run = await prisma.orderRun.findUnique({
    where: { id: runId },
    include: {
      card: true,
      giftCard: true,
      accounts: { include: { account: true }, orderBy: { sortOrder: 'asc' } },
    },
  });

  if (!run) throw new Error(`OrderRun ${runId} not found`);

  const linkedAccounts = run.accounts.map((a) => a.account);
  if (linkedAccounts.length === 0) throw new Error('No account linked to run');

  const bot = new FlipkartCheckoutBot({
    onStatusChange: async (status, meta) => {
      await prisma.orderRun.update({ where: { id: runId }, data: { status } });
      broadcastOrderStatus(runId, status, meta);
    },
    onNotification: async (type, title, message) => {
      await prisma.notification.create({ data: { type, title, message, metadata: { runId } } });
      broadcastNotification({ type, title, message, metadata: { runId } });
    },
  });

  for (let i = 0; i < run.repeatCount; i++) {
    await prisma.orderRun.update({
      where: { id: runId },
      data: { currentIteration: i + 1, status: OrderRunStatus.LoggingIn },
    });
    broadcastOrderStatus(runId, OrderRunStatus.LoggingIn, { step: 'starting' });

    const accountLink = linkedAccounts[i % linkedAccounts.length];
    const freshAccount = await prisma.account.findUnique({ where: { id: accountLink.id } });
    if (!freshAccount) throw new Error(`Account ${accountLink.id} not found`);

    const coupon = await prisma.coupon.findFirst({
      where: { accountId: freshAccount.id, isActive: true },
    });

    const freshRun = await prisma.orderRun.findUnique({
      where: { id: runId },
      include: {
        card: true,
        giftCard: true,
        accounts: { include: { account: true }, orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!freshRun) throw new Error(`OrderRun ${runId} not found on refresh`);

    console.log(
      `[order-worker] Starting run ${runId} iteration ${i + 1}/${run.repeatCount} account=${freshAccount.email}`,
    );

    try {
      await bot.launch(freshAccount.proxyUrl);
      await bot.login({ run: freshRun, account: freshAccount, coupon });
      await bot.addAddressFromCheckoutData({ run: freshRun, account: freshAccount, coupon });

      const { cartTotal, deliveryDate } = await bot.proceedToProductAndSelectDeliveryAddress({
        run: freshRun,
        account: freshAccount,
        coupon,
      });

      await prisma.orderRun.update({
        where: { id: runId },
        data: {
          status: OrderRunStatus.InCart,
          flipkartOrderId: null,
          cartTotal,
          estimatedDelivery: deliveryDate,
        },
      });
      broadcastOrderStatus(runId, OrderRunStatus.InCart, {
        step: 'checkout_ready',
        cartTotal,
      });
      await new Promise((r) => setTimeout(r, 3000));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      await prisma.orderRun.update({
        where: { id: runId },
        data: { status: OrderRunStatus.Failed, errorMessage: message },
      });
      broadcastOrderStatus(runId, OrderRunStatus.Failed, { error: message });
      if (process.env.HEADLESS === 'false') {
        await new Promise((r) => setTimeout(r, 8000));
      }
      throw err;
    } finally {
      await bot.close();
    }
  }

  return { success: true, runId };
}

export async function handleOrderRunJobFailed(runId: string, err: Error): Promise<void> {
  await prisma.orderRun
    .update({
      where: { id: runId },
      data: { status: OrderRunStatus.Failed, errorMessage: err.message },
    })
    .catch(() => {});
  broadcastOrderStatus(runId, OrderRunStatus.Failed, { error: err.message });
}

/** Start checkout bot immediately when Redis queue is unavailable (local dev). */
export function runOrderRunInline(runId: string): void {
  void processOrderRunJob(runId).catch(async (err) => {
    await handleOrderRunJobFailed(runId, err instanceof Error ? err : new Error(String(err)));
  });
}
