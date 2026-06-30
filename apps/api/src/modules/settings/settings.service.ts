import { ConcurrencySchema } from './settings.validators';
import * as settingsRepo from './settings.repository';

export async function getConcurrency() {
  const setting = await settingsRepo.getConcurrencySetting();
  return { limit: (setting?.value as { limit?: number })?.limit ?? 2 };
}

export async function updateConcurrency(body: unknown) {
  const { limit } = ConcurrencySchema.parse(body);
  await settingsRepo.upsertConcurrencySetting(limit);
  return { limit };
}

export async function getApkStatus() {
  const sessions = await settingsRepo.findRecentApkSessions();
  const connected = sessions.some(
    (s) => s.isConnected && s.lastHeartbeat && Date.now() - s.lastHeartbeat.getTime() < 60_000,
  );
  return { connected, sessions };
}
