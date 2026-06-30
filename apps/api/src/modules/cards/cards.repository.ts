import { prisma } from '@flipkart/database';

export async function findCards(where: object) {
  return prisma.card.findMany({ where, orderBy: { createdAt: 'desc' } });
}

export async function findCardsForExport(where: object) {
  return prisma.card.findMany({ where, orderBy: { bank: 'asc' } });
}

export async function createCard(data: object) {
  return prisma.card.create({ data: data as Parameters<typeof prisma.card.create>[0]['data'] });
}

export async function updateCard(id: string, data: object) {
  return prisma.card.update({ where: { id }, data: data as Parameters<typeof prisma.card.update>[0]['data'] });
}

export async function deactivateCard(id: string) {
  return prisma.card.update({ where: { id }, data: { isActive: false } });
}

export async function createCardsTransaction(rows: object[]) {
  return prisma.$transaction(
    rows.map((row) =>
      prisma.card.create({ data: row as Parameters<typeof prisma.card.create>[0]['data'] }),
    ),
  );
}
