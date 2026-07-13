/**
 * Persist helpers for Playwright login — either direct Prisma (API server)
 * or HTTP back to VPS when running as local desktop agent.
 *
 * Local agent sets:
 *   AUTOMATION_PERSIST_BASE=https://api.flipkart.flightpath.co.in
 *   AUTOMATION_PERSIST_TOKEN=<member JWT>
 */
export async function persistAccountFields(
  accountId: string,
  data: Record<string, unknown>,
): Promise<void> {
  const base = process.env.AUTOMATION_PERSIST_BASE?.replace(/\/$/, '');
  const token = process.env.AUTOMATION_PERSIST_TOKEN;
  if (base && token) {
    const res = await fetch(`${base}/api/desktop/persist-account`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ accountId, ...data }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`persist-account failed HTTP ${res.status}: ${text}`);
    }
    return;
  }

  const { prisma } = await import('@flipkart/database');
  await prisma.account.update({ where: { id: accountId }, data: data as never });
}
