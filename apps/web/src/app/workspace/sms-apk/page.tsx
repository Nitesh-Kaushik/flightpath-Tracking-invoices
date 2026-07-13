'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

interface ApkSession {
  deviceId: string;
  deviceName?: string;
  lastHeartbeat?: string;
}

interface OtpUser {
  id: number;
  email?: string;
  phone?: string;
  name?: string;
  role?: string;
  otp_key?: string;
  status?: string;
}

interface OtpConfig {
  serverUrl?: string;
  backend?: string;
  counts?: { users?: number; workstations?: number };
  endpoints?: { adminWeb?: string; apkDownload?: string; otpWait?: string };
}

export default function SmsApkPage() {
  const [connected, setConnected] = useState(false);
  const [sessions, setSessions] = useState<ApkSession[]>([]);
  const [otpStatus, setOtpStatus] = useState<{ configured: boolean; url: string | null } | null>(null);
  const [otpConfig, setOtpConfig] = useState<OtpConfig | null>(null);
  const [otpUsers, setOtpUsers] = useState<OtpUser[]>([]);
  const [otpError, setOtpError] = useState('');
  const [loadingOtp, setLoadingOtp] = useState(true);

  useEffect(() => {
    const poll = () => {
      apiFetch<{ connected: boolean; sessions: ApkSession[] }>('/api/settings/apk-status')
        .then((d) => {
          setConnected(d.connected);
          setSessions(d.sessions ?? []);
        })
        .catch(() => setConnected(false));
    };
    poll();
    const id = setInterval(poll, 10_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    (async () => {
      setLoadingOtp(true);
      setOtpError('');
      try {
        const status = await apiFetch<{ configured: boolean; url: string | null }>('/api/otp-platform/status');
        setOtpStatus(status);
        if (!status.configured) {
          setLoadingOtp(false);
          return;
        }
        const [config, usersData] = await Promise.all([
          apiFetch<OtpConfig>('/api/otp-platform/config'),
          apiFetch<{ users: OtpUser[] }>('/api/otp-platform/users'),
        ]);
        setOtpConfig(config);
        setOtpUsers(usersData.users ?? []);
      } catch (err) {
        setOtpError(err instanceof Error ? err.message : 'OTP platform unavailable');
      } finally {
        setLoadingOtp(false);
      }
    })();
  }, []);

  const adminUrl =
    otpConfig?.endpoints?.adminWeb ??
    (typeof window !== 'undefined' && window.location.hostname.includes('flightpath.co.in')
      ? 'https://otp.flightpath.co.in/admin.html'
      : otpStatus?.url
        ? `${otpStatus.url.replace(/\/$/, '')}/admin.html`
        : null);

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold">SMS OTP Platform</h2>
        <p className="text-slate-500 text-sm">
          Unified OTP admin — same credentials as sms-otp-forwarder (e.g. admin@otp-platform.local)
        </p>
      </header>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 flex items-center gap-4">
        <div className={`w-4 h-4 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
        <div>
          <p className="font-medium">{connected ? 'Flipkart APK listener connected' : 'Flipkart APK listener offline'}</p>
          <p className="text-sm text-slate-500">
            {connected
              ? 'In-app OTP webhook active for checkout automation'
              : 'Configure android/sms-listener or sms-otp-forwarder APK on phones'}
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">OTP Platform Admin</h3>
            <p className="text-sm text-slate-500">
              {otpStatus?.configured
                ? `Connected to ${otpStatus.url}`
                : 'Set OTP_PLATFORM_URL in API .env to enable'}
            </p>
          </div>
          {adminUrl && (
            <a
              href={adminUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg"
            >
              Open full OTP admin ↗
            </a>
          )}
        </div>

        {loadingOtp && <p className="text-sm text-slate-500">Loading OTP platform…</p>}
        {otpError && <p className="text-sm text-red-400">{otpError}</p>}

        {otpConfig && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <div className="rounded-lg bg-[var(--bg)] p-3">
              <p className="text-slate-500">Users</p>
              <p className="text-xl font-semibold">{otpConfig.counts?.users ?? '—'}</p>
            </div>
            <div className="rounded-lg bg-[var(--bg)] p-3">
              <p className="text-slate-500">Backend</p>
              <p className="font-medium">{otpConfig.backend ?? '—'}</p>
            </div>
            <div className="rounded-lg bg-[var(--bg)] p-3 col-span-2">
              <p className="text-slate-500">PC wait command</p>
              <p className="font-mono text-xs truncate">{otpConfig.endpoints?.otpWait ?? 'python otp_platform.py wait-key FP-…'}</p>
            </div>
          </div>
        )}

        {otpUsers.length > 0 && (
          <table className="w-full text-sm rounded-xl border border-[var(--border)] overflow-hidden">
            <thead className="bg-[var(--bg)] text-slate-500 text-left">
              <tr>
                <th className="p-3">Name</th>
                <th className="p-3">Email / Phone</th>
                <th className="p-3">Role</th>
                <th className="p-3">OTP Key</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {otpUsers.map((u) => (
                <tr key={u.id} className="border-t border-[var(--border)]">
                  <td className="p-3">{u.name ?? '—'}</td>
                  <td className="p-3">{u.email || u.phone || '—'}</td>
                  <td className="p-3 capitalize">{u.role ?? '—'}</td>
                  <td className="p-3 font-mono text-xs">{u.otp_key || '—'}</td>
                  <td className="p-3">{u.status ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {sessions.length > 0 && (
        <table className="w-full text-sm rounded-xl border border-[var(--border)] overflow-hidden">
          <thead className="bg-[var(--surface)] text-slate-500 text-left">
            <tr>
              <th className="p-3">Device</th>
              <th className="p-3">Last Heartbeat</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.deviceId} className="border-t border-[var(--border)]">
                <td className="p-3">{s.deviceName ?? s.deviceId}</td>
                <td className="p-3">{s.lastHeartbeat ? new Date(s.lastHeartbeat).toLocaleString() : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
