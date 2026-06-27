import type { Page } from 'playwright';
import { prisma } from '@flipkart/database';

/**
 * Scrapes Flipkart "My Orders" for status updates and delivery verification OTP.
 */
export class FlipkartTrackingScraper {
  constructor(private readonly page: Page) {}

  async scrapeOrders(accountId: string): Promise<void> {
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      select: { ownerId: true },
    });
    const ownerId = account?.ownerId ?? undefined;

    await this.page.goto('https://www.flipkart.com/account/orders', {
      waitUntil: 'domcontentloaded',
    });

    const orderCards = this.page.locator("xpath=//div[contains(@class,'order') or contains(@data-testid,'order')]");
    const count = await orderCards.count();

    for (let i = 0; i < Math.min(count, 20); i++) {
      const card = orderCards.nth(i);
      const text = await card.innerText().catch(() => '');

      const orderIdMatch = text.match(/OD\d{18,}/);
      if (!orderIdMatch) continue;

      const deliveryOtp = await this.extractDeliveryOtp(card);
      const statusMatch = text.match(/(Delivered|Shipped|Out for delivery|Cancelled|Pending)/i);

      await prisma.trackingEntry.upsert({
        where: {
          id: `${accountId}-${orderIdMatch[0]}`,
        },
        create: {
          id: `${accountId}-${orderIdMatch[0]}`,
          flipkartOrderId: orderIdMatch[0],
          deliveryStatus: statusMatch?.[1] ?? 'Unknown',
          deliveryOtp,
          accountId,
          ownerId,
          source: 'Internal',
        },
        update: {
          deliveryStatus: statusMatch?.[1] ?? 'Unknown',
          deliveryOtp,
          updatedAt: new Date(),
        },
      }).catch(async () => {
        // Fallback if composite id upsert fails — create new entry
        await prisma.trackingEntry.create({
          data: {
            flipkartOrderId: orderIdMatch[0],
            deliveryStatus: statusMatch?.[1] ?? 'Unknown',
            deliveryOtp,
            accountId,
            ownerId,
            source: 'Internal',
          },
        });
      });
    }
  }

  private async extractDeliveryOtp(card: ReturnType<Page['locator']>): Promise<string | null> {
    const otpSelectors = [
      "xpath=.//*[contains(text(),'Delivery Verification') or contains(text(),'delivery OTP') or contains(text(),'Delivery PIN')]",
      "xpath=.//*[contains(@class,'otp') or contains(@class,'pin')]",
    ];

    for (const sel of otpSelectors) {
      try {
        const el = card.locator(sel).first();
        const text = await el.innerText({ timeout: 2000 });
        const otpMatch = text.match(/\b(\d{4,6})\b/);
        if (otpMatch) return otpMatch[1];
      } catch {
        // continue
      }
    }
    return null;
  }
}
