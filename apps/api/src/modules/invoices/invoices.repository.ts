import { prisma } from '@flipkart/database';

export async function findInvoiceRecords(where: object) {
  return prisma.invoiceRecord.findMany({
    where,
    orderBy: { parsedAt: 'desc' },
  });
}

export async function createInvoiceRecords(rows: object[]) {
  return prisma.$transaction(
    rows.map((inv) =>
      prisma.invoiceRecord.create({ data: inv as Parameters<typeof prisma.invoiceRecord.create>[0]['data'] }),
    ),
  );
}
