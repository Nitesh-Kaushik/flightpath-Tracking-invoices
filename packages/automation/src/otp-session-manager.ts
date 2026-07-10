import { EventEmitter } from 'node:events';
import { prisma, OtpSessionStatus } from '@flipkart/database';

export interface OtpPayload {
  sessionId: string;
  otp: string;
  deviceId?: string;
  accountEmail?: string;
}

/**
 * In-memory bridge between the APK webhook and paused Playwright sessions.
 * Redis-backed persistence is handled via OtpSession table; this emitter
 * delivers OTP to the waiting worker within the same process.
 */
class OtpSessionManager extends EventEmitter {
  private readonly TIMEOUT_MS = Number(process.env.OTP_TIMEOUT_MS ?? 300_000);

  async createSession(accountEmail: string, orderRunId?: string | null): Promise<string> {
    const session = await prisma.otpSession.create({
      data: {
        orderRunId: orderRunId ?? null,
        accountEmail,
        expiresAt: new Date(Date.now() + this.TIMEOUT_MS),
      },
    });
    return session.id;
  }

  waitForOtp(sessionId: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(async () => {
        this.removeAllListeners(`otp:${sessionId}`);
        await prisma.otpSession.update({
          where: { id: sessionId },
          data: { status: OtpSessionStatus.Expired },
        });
        reject(new Error(`OTP timeout for session ${sessionId}`));
      }, this.TIMEOUT_MS);

      this.once(`otp:${sessionId}`, (otp: string) => {
        clearTimeout(timer);
        resolve(otp);
      });
    });
  }

  async resolveOtp(payload: OtpPayload): Promise<{ success: boolean; message: string }> {
    const session = await prisma.otpSession.findUnique({
      where: { id: payload.sessionId },
    });

    if (!session) {
      return { success: false, message: 'Session not found' };
    }

    if (session.status !== OtpSessionStatus.Pending) {
      return { success: false, message: `Session already ${session.status}` };
    }

    if (session.expiresAt < new Date()) {
      await prisma.otpSession.update({
        where: { id: session.id },
        data: { status: OtpSessionStatus.Expired },
      });
      return { success: false, message: 'Session expired' };
    }

    if (!/^\d{6}$/.test(payload.otp)) {
      return { success: false, message: 'Invalid OTP format' };
    }

    await prisma.otpSession.update({
      where: { id: session.id },
      data: {
        otp: payload.otp,
        status: OtpSessionStatus.Received,
        deviceId: payload.deviceId,
        resolvedAt: new Date(),
      },
    });

    this.emit(`otp:${session.id}`, payload.otp);
    return { success: true, message: 'OTP delivered to automation worker' };
  }

  async resolveManualOtp(sessionId: string, otp: string): Promise<void> {
    await prisma.otpSession.update({
      where: { id: sessionId },
      data: {
        otp,
        status: OtpSessionStatus.Manual,
        resolvedAt: new Date(),
      },
    });
    this.emit(`otp:${sessionId}`, otp);
  }
}

export const otpSessionManager = new OtpSessionManager();

/**
 * Regex used by both the Android APK and server-side validation.
 * Matches Flipkart SMS patterns like: "123456 is your OTP for Flipkart"
 */
export const FLIPKART_OTP_REGEX = /(?:flipkart|fkrt)[\s\S]{0,80}?(\d{6})|(\d{6})[\s\S]{0,40}?(?:flipkart|fkrt)/i;

export function extractOtpFromSms(body: string): string | null {
  const match = body.match(FLIPKART_OTP_REGEX);
  if (!match) return null;
  return match[1] ?? match[2] ?? null;
}
