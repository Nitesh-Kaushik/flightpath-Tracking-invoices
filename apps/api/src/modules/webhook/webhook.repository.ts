import { prisma } from '@flipkart/database';

export async function findFirstUser() {
  return prisma.user.findFirst();
}

export async function findUserById(id: string) {
  return prisma.user.findUnique({ where: { id } });
}

export async function upsertApkSession(
  deviceId: string,
  data: {
    deviceName?: string;
    userId: string;
    isConnected: boolean;
    lastHeartbeat: Date;
  },
) {
  return prisma.apkSession.upsert({
    where: { deviceId },
    create: {
      deviceId,
      deviceName: data.deviceName,
      userId: data.userId,
      isConnected: data.isConnected,
      lastHeartbeat: data.lastHeartbeat,
    },
    update: {
      deviceName: data.deviceName,
      isConnected: data.isConnected,
      lastHeartbeat: data.lastHeartbeat,
    },
  });
}

export async function upsertApkHeartbeat(deviceId: string, userId: string) {
  return prisma.apkSession.upsert({
    where: { deviceId },
    create: {
      deviceId,
      userId,
      isConnected: true,
      lastHeartbeat: new Date(),
    },
    update: { isConnected: true, lastHeartbeat: new Date() },
  });
}
