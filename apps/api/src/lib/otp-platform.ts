const TOKEN_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let cached: { token: string; expiresAt: number } | null = null;

function baseUrl(): string | null {
  const url = process.env.OTP_PLATFORM_URL?.trim();
  return url ? url.replace(/\/$/, '') : null;
}

function serviceCredentials(): { email: string; password: string } | null {
  const email =
    process.env.OTP_PLATFORM_ADMIN_EMAIL?.trim() ||
    process.env.OTP_ADMIN_EMAIL?.trim() ||
    process.env.ADMIN_EMAIL?.trim();
  const password =
    process.env.OTP_PLATFORM_ADMIN_PASSWORD?.trim() ||
    process.env.OTP_ADMIN_PASSWORD?.trim() ||
    process.env.ADMIN_PASSWORD?.trim();
  if (!email || !password) return null;
  return { email, password };
}

export function isOtpPlatformConfigured(): boolean {
  return Boolean(baseUrl() && serviceCredentials());
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs = 8000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function loginOtpPlatform(
  identifier: string,
  password: string,
): Promise<{ accessToken: string; user: { email?: string; name?: string; role?: string } } | null> {
  const url = baseUrl();
  if (!url) return null;

  let res: Response;
  try {
    res = await fetchWithTimeout(`${url}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: identifier, identifier, password }),
    });
  } catch {
    return null;
  }

  if (!res.ok) return null;
  const data = (await res.json()) as {
    accessToken: string;
    user?: { email?: string; name?: string; role?: string };
  };
  if (!data.accessToken || data.user?.role !== 'admin') return null;
  return { accessToken: data.accessToken, user: data.user ?? {} };
}

export async function getOtpAdminToken(): Promise<string | null> {
  if (cached && cached.expiresAt > Date.now()) return cached.token;

  const creds = serviceCredentials();
  const url = baseUrl();
  if (!creds || !url) return null;

  const session = await loginOtpPlatform(creds.email, creds.password);
  if (!session) return null;

  cached = { token: session.accessToken, expiresAt: Date.now() + TOKEN_TTL_MS };
  return session.accessToken;
}

export async function otpPlatformFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const url = baseUrl();
  if (!url) throw new Error('OTP platform URL not configured');

  const token = await getOtpAdminToken();
  if (!token) throw new Error('OTP platform admin credentials not configured or login failed');

  const res = await fetch(`${url}${path.startsWith('/') ? path : `/${path}`}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers as Record<string, string>),
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OTP platform ${res.status}: ${text.slice(0, 200)}`);
  }

  const ct = res.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) return res.json() as Promise<T>;
  return res as unknown as T;
}
