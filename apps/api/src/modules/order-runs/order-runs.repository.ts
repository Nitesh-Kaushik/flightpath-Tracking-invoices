import { PaymentOption, prisma } from '@flipkart/database';

export async function findOrderRuns(where: object) {
  return prisma.orderRun.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      card: { select: { id: true, bank: true, cardName: true } },
      giftCard: { select: { id: true } },
      accounts: { include: { account: { select: { email: true, status: true } } } },
    },
  });
}

export async function findAccountsByEmails(emails: string[], where: object) {
  return prisma.account.findMany({
    where: { email: { in: emails }, ...where },
  });
}

export async function findCard(id: string, where: object) {
  return prisma.card.findFirst({ where: { id, ...where } });
}

export async function findGiftCard(id: string, where: object) {
  return prisma.giftCard.findFirst({ where: { id, ...where } });
}

export async function createOrderRun(data: object) {
  return prisma.orderRun.create({ data: data as Parameters<typeof prisma.orderRun.create>[0]['data'] });
}

export async function updateOrderRunJobId(id: string, jobId: string) {
  return prisma.orderRun.update({ where: { id }, data: { jobId } });
}

export async function findOrderRunById(id: string) {
  return prisma.orderRun.findUnique({ where: { id } });
}
