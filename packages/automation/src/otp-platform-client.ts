import { prisma } from '@flipkart/database';

const OTP_KEY_REGEX = /^FP-[A-Z0-9]{8}$/i;

function platformBaseUrl(): string | null {
  const url = process.env.OTP_PLATFORM_URL?.trim();
  return url ? url.replace(/\/$/, '') : null;
}

function adminCredentials(): { email: string; password: string } | null {
  const email = process.env.OTP_PLATFORM_ADMIN_EMAIL?.trim();
  const password = process.env.OTP_PLATFORM_ADMIN_PASSWORD?.trim();
  if (!email || !password) return null;
  return { email, password };
}

async function fetchJson<T>(input: string, init: RequestInit, timeoutMs = 15000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(input, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Resolve FP-… key for an account email (DB first, then OTP platform admin API). */
export async function resolveOtpKeyForEmail(
  accountEmail: string,
  otpKey?: string | null,
): Promise<string | null> {
  if (otpKey && OTP_KEY_REGEX.test(otpKey)) return otpKey;

  const fromDb = await prisma.account.findUnique({
    where: { email: accountEmail },
    select: { otpKey: true },
  });
  if (fromDb?.otpKey && OTP_KEY_REGEX.test(fromDb.otpKey)) return fromDb.otpKey;

  const base = platformBaseUrl();
  const creds = adminCredentials();
  if (!base || !creds) return null;

  const login = await fetchJson<{ accessToken?: string; user?: { role?: string } }>(
    `${base}/api/auth/login`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: creds.email, identifier: creds.email, password: creds.password }),
    },
  );
  if (!login?.accessToken || login.user?.role !== 'admin') return null;

  const users = await fetchJson<{ users?: { email?: string; otp_key?: string }[] }>(
    `${base}/api/users`,
    { headers: { Authorization: `Bearer ${login.accessToken}` } },
  );

  const match = users?.users?.find(
    (u) => u.email?.toLowerCase() === accountEmail.toLowerCase() && u.otp_key,
  );
  if (!match?.otp_key || !OTP_KEY_REGEX.test(match.otp_key)) return null;

  await prisma.account
    .update({
      where: { email: accountEmail },
      data: { otpKey: match.otp_key },
    })
    .catch(() => {});

  return match.otp_key;
}

/** Long-poll OTP platform until OTP arrives or abort signal fires. */
export async function waitForOtpFromPlatform(
  otpKey: string,
  sinceMs: number,
  signal: AbortSignal,
): Promise<string | null> {
  const base = platformBaseUrl();
  if (!base || !OTP_KEY_REGEX.test(otpKey)) return null;

  const deadline = Date.now() + Number(process.env.OTP_TIMEOUT_MS ?? 300_000);

  while (!signal.aborted && Date.now() < deadline) {
    const remainingSec = Math.max(5, Math.min(120, Math.ceil((deadline - Date.now()) / 1000)));
    const url =
      `${base}/v1/otp/wait?key=${encodeURIComponent(otpKey)}` +
      `&timeout=${remainingSec}&since=${sinceMs}`;

    try {
      const res = await fetch(url, { signal });
      if (res.status === 200) {
        const data = (await res.json()) as { otp?: string; code?: string };
        const otp = String(data.otp ?? data.code ?? '').trim();
        if (/^\d{6}$/.test(otp)) return otp;
      }
      if (res.status === 404) {
        console.warn(`[otp-platform] Invalid OTP key ${otpKey}`);
        return null;
      }
      // 408 = long-poll timeout — loop again
    } catch (err) {
      if (signal.aborted) return null;
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('aborted')) {
        console.warn('[otp-platform] Poll error — retrying:', msg);
      }
      await sleep(2000);
    }
  }

  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function isOtpPlatformConfigured(): boolean {
  return Boolean(platformBaseUrl());
}
