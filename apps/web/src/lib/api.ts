import { getApiBase } from './api-base';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('accessToken');
}

export function setTokens(access: string, refresh: string): void {
  localStorage.setItem('accessToken', access);
  localStorage.setItem('refreshToken', refresh);
}

export function clearTokens(): void {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = headers['Content-Type'] ?? 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(`${getApiBase()}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(0, 'Network error — could not reach the server. Try again in a moment.');
  }

  if (res.status === 401 && token) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      headers.Authorization = `Bearer ${getToken()}`;
      const retry = await fetch(`${getApiBase()}${path}`, { ...options, headers });
      if (!retry.ok) throw new ApiError(retry.status, await retry.text());
      if (retry.headers.get('content-type')?.includes('application/json')) {
        return retry.json();
      }
      return retry as unknown as T;
    }
    clearTokens();
    if (typeof window !== 'undefined') window.location.href = '/login';
    throw new ApiError(401, 'Session expired');
  }

  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const parsed = JSON.parse(text) as {
        error?: string;
        message?: string;
        details?: { fieldErrors?: Record<string, string[]> };
      };
      if (parsed.details?.fieldErrors) {
        const fieldMsgs = Object.entries(parsed.details.fieldErrors)
          .flatMap(([field, msgs]) => msgs.map((m) => `${field}: ${m}`));
        if (fieldMsgs.length) message = fieldMsgs.join('; ');
      } else {
        message = parsed.error ?? parsed.message ?? text;
      }
    } catch {
      /* keep raw text */
    }
    throw new ApiError(res.status, message);
  }

  const ct = res.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) return res.json();
  return res as unknown as T;
}

export async function restoreSession(): Promise<{
  accessToken: string;
  refreshToken: string;
  user: unknown;
} | null> {
  if (typeof window === 'undefined') return null;

  const access = localStorage.getItem('accessToken');
  const refresh = localStorage.getItem('refreshToken');
  const timeoutMs = 10_000;

  if (access) {
    try {
      const meRes = await fetch(`${getApiBase()}/api/auth/me`, {
        headers: { Authorization: `Bearer ${access}` },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (meRes.ok) {
        const user = await meRes.json();
        localStorage.setItem('user', JSON.stringify(user));
        return {
          accessToken: access,
          refreshToken: refresh || '',
          user,
        };
      }
    } catch {
      /* try refresh below */
    }
  }

  if (!refresh) return null;

  try {
    const res = await fetch(`${getApiBase()}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const tokens = (await res.json()) as { accessToken: string; refreshToken: string };
    setTokens(tokens.accessToken, tokens.refreshToken);

    const meRes = await fetch(`${getApiBase()}/api/auth/me`, {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!meRes.ok) return null;
    const user = await meRes.json();
    localStorage.setItem('user', JSON.stringify(user));
    return { ...tokens, user };
  } catch {
    return null;
  }
}

async function tryRefresh(): Promise<boolean> {
  const refresh = localStorage.getItem('refreshToken');
  if (!refresh) return false;
  try {
    const res = await fetch(`${getApiBase()}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    setTokens(data.accessToken, data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function downloadExport(path: string, filename: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${getApiBase()}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Export failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
