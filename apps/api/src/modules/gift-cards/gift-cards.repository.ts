import { prisma } from '@flipkart/database';

export async function findGiftCards(where: object) {
  return prisma.giftCard.findMany({ where, orderBy: { createdAt: 'desc' } });
}

export async function createGiftCard(data: object) {
  return prisma.giftCard.create({ data: data as Parameters<typeof prisma.giftCard.create>[0]['data'] });
}

export async function deactivateGiftCard(id: string) {
  return prisma.giftCard.update({ where: { id }, data: { isActive: false } });
}

export async function createGiftCardsTransaction(rows: object[]) {
  return prisma.$transaction(
    rows.map((row) =>
      prisma.giftCard.create({ data: row as Parameters<typeof prisma.giftCard.create>[0]['data'] }),
    ),
  );
}
