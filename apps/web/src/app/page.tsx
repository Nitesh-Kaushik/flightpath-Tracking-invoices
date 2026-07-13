'use client';

import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { getSocketUrl } from '@/lib/api-base';

interface Notification {
  type: string;
  title: string;
  message: string;
  ts: string;
}

const STATUS_COLORS: Record<string, string> = {
  Pending: 'text-slate-400',
  Queued: 'text-slate-500',
  LoggingIn: 'text-blue-400',
  InCart: 'text-indigo-400',
  Success: 'text-green-400',
  Failed: 'text-red-400',
  CaptchaBlocked: 'text-orange-400',
  ManualIntervention: 'text-orange-400',
};

export default function DashboardPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [activeRuns, setActiveRuns] = useState<{ runId: string; status: string }[]>([]);

  useEffect(() => {
    const socket = io(getSocketUrl());
    socket.on('notification', (n: Notification) => {
      setNotifications((prev) => [n, ...prev].slice(0, 20));
    });
    socket.on('order:status', ({ runId, status }: { runId: string; status: string }) => {
      setActiveRuns((prev) => {
        const idx = prev.findIndex((r) => r.runId === runId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { runId, status };
          return next;
        }
        return [{ runId, status }, ...prev].slice(0, 10);
      });
    });
    return () => { socket.disconnect(); };
  }, []);

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold">Dashboard & Notifications</h2>
        <p className="text-slate-500 text-sm mt-1">Live system alerts and order activity</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="font-medium mb-4">Active Runs</h3>
          {activeRuns.length === 0 ? (
            <p className="text-slate-500 text-sm">No active order runs</p>
          ) : (
            <ul className="space-y-2">
              {activeRuns.map((r) => (
                <li key={r.runId} className="flex justify-between text-sm border-b border-[var(--border)] pb-2">
                  <span className="font-mono text-xs text-slate-500">{r.runId.slice(0, 12)}…</span>
                  <span className={STATUS_COLORS[r.status] ?? 'text-slate-700'}>{r.status}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="font-medium mb-4">Notifications</h3>
          {notifications.length === 0 ? (
            <p className="text-slate-500 text-sm">No alerts</p>
          ) : (
            <ul className="space-y-3">
              {notifications.map((n, i) => (
                <li key={i} className="text-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400">
                      {n.type}
                    </span>
                    <span className="font-medium">{n.title}</span>
                  </div>
                  <p className="text-slate-500 mt-1">{n.message}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
