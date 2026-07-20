import { EventEmitter } from 'node:events';
import { prisma, OtpSessionStatus } from '@flipkart/database';
import { decryptAccountPassword } from './crypto';
import {
  isInstamailWebmailConfigured,
  waitForOtpFromInstamailWebmail,
} from './instamail-otp-client';
import { resolveOtpKeyForEmail, waitForOtpFromPlatform, isOtpPlatformConfigured } from './otp-platform-client';

export type OtpAccountCredentials = {
  email: string;
  password?: string | null;
  passwordEnc?: string | null;
  otpKey?: string | null;
};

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
  private readonly platformPolls = new Map<string, AbortController>();
  private readonly webmailPolls = new Map<string, AbortController>();

  /** Poll SMS OTP platform (by account email / FP key) and deliver to waiting bot. */
  startPlatformPoll(sessionId: string, accountEmail: string, otpKey?: string | null): void {
    this.stopPlatformPoll(sessionId);
    if (!isOtpPlatformConfigured()) return;

    const controller = new AbortController();
    this.platformPolls.set(sessionId, controller);
    const sinceMs = Date.now();

    void (async () => {
      const key = await resolveOtpKeyForEmail(accountEmail, otpKey);
      if (!key) {
        console.warn(
          `[otp-platform] No FP key for ${accountEmail} — sync OTP keys or set Account.otpKey`,
        );
        return;
      }

      console.log(`[otp-platform] Auto OTP poll started for ${accountEmail} (${key})`);
      const otp = await waitForOtpFromPlatform(key, sinceMs, controller.signal);
      if (!otp || controller.signal.aborted) return;

      const result = await this.resolveOtp({ sessionId, otp, accountEmail });
      if (result.success) {
        console.log(`[otp-platform] OTP delivered for ${accountEmail}`);
      }
    })().finally(() => {
      this.platformPolls.delete(sessionId);
    });
  }

  stopPlatformPoll(sessionId: string): void {
    this.platformPolls.get(sessionId)?.abort();
    this.platformPolls.delete(sessionId);
  }

  /** Poll Instamail/cPanel webmail and deliver OTP to waiting bot. */
  startWebmailPoll(sessionId: string, account: OtpAccountCredentials): void {
    this.stopWebmailPoll(sessionId);
    if (!isInstamailWebmailConfigured()) return;

    const mailboxPassword = decryptAccountPassword(account);
    if (!mailboxPassword) {
      console.warn(`[instamail] No password on account ${account.email} — webmail OTP disabled`);
      return;
    }

    const controller = new AbortController();
    this.webmailPolls.set(sessionId, controller);
    const sinceMs = Date.now();

    void (async () => {
      console.log(`[instamail] Auto webmail OTP poll started for ${account.email}`);
      const otp = await waitForOtpFromInstamailWebmail(
        account.email,
        mailboxPassword,
        sinceMs,
        controller.signal,
      );
      if (!otp || controller.signal.aborted) return;

      const result = await this.resolveOtp({ sessionId, otp, accountEmail: account.email });
      if (result.success) {
        console.log(`[instamail] OTP delivered for ${account.email}`);
      }
    })().finally(() => {
      this.webmailPolls.delete(sessionId);
    });
  }

  stopWebmailPoll(sessionId: string): void {
    this.webmailPolls.get(sessionId)?.abort();
    this.webmailPolls.delete(sessionId);
  }

  /** Start SMS platform + Instamail webmail polls in parallel (first OTP wins). */
  startAutoOtpPolls(sessionId: string, account: OtpAccountCredentials): void {
    this.startPlatformPoll(sessionId, account.email, account.otpKey);
    this.startWebmailPoll(sessionId, account);
  }

  stopAllPolls(sessionId: string): void {
    this.stopPlatformPoll(sessionId);
    this.stopWebmailPoll(sessionId);
  }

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
      let settled = false;
      const finish = (otp: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearInterval(dbPoll);
        this.off(`otp:${sessionId}`, onOtp);
        resolve(otp);
      };

      const onOtp = (otp: string) => finish(otp);

      const timer = setTimeout(async () => {
        if (settled) return;
        settled = true;
        clearInterval(dbPoll);
        this.removeAllListeners(`otp:${sessionId}`);
        await prisma.otpSession.update({
          where: { id: sessionId },
          data: { status: OtpSessionStatus.Expired },
        }).catch(() => {});
        reject(new Error(`OTP timeout for session ${sessionId}`));
      }, this.TIMEOUT_MS);

      // Cross-process: API/agent may write OTP to DB; EventEmitter only works in-process.
      const dbPoll = setInterval(() => {
        void this.readResolvedOtp(sessionId).then((otp) => {
          if (otp) {
            this.stopAllPolls(sessionId);
            finish(otp);
          }
        });
      }, 1000);

      this.once(`otp:${sessionId}`, onOtp);
      void this.readResolvedOtp(sessionId).then((otp) => {
        if (otp) {
          this.stopAllPolls(sessionId);
          finish(otp);
        }
      });
    });
  }

  /** Read OTP written by another process (Tracking page / API webhook). */
  async readResolvedOtp(sessionId: string): Promise<string | null> {
    const session = await prisma.otpSession.findUnique({
      where: { id: sessionId },
      select: { status: true, otp: true, expiresAt: true },
    });
    if (!session?.otp) return null;
    if (session.expiresAt < new Date()) return null;
    if (
      session.status !== OtpSessionStatus.Received &&
      session.status !== OtpSessionStatus.Manual
    ) {
      return null;
    }
    if (!/^\d{6}$/.test(session.otp)) return null;
    return session.otp;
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

    this.stopAllPolls(session.id);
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
    this.stopAllPolls(sessionId);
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
