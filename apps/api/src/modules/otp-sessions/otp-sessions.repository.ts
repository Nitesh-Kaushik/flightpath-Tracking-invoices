import { prisma, OtpSessionStatus } from '@flipkart/database';

export async function findPendingSessions() {
  return prisma.otpSession.findMany({
    where: {
      status: OtpSessionStatus.Pending,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
    take: 5,
    select: {
      id: true,
      accountEmail: true,
      orderRunId: true,
      expiresAt: true,
      createdAt: true,
    },
  });
}

export async function findSessionById(id: string) {
  return prisma.otpSession.findUnique({ where: { id } });
}

export async function findRecentSessions() {
  return prisma.otpSession.findMany({
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
}
