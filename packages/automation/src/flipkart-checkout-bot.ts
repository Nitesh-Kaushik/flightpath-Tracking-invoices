import type { Browser, BrowserContext, BrowserContextOptions, Page } from 'playwright';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import {
  Account,
  Card,
  Coupon,
  GiftCard,
  OrderRun,
  OrderRunStatus,
  PaymentOption,
  prisma,
} from '@flipkart/database';
import { decryptCard, decryptGiftCard } from './crypto';
import { otpSessionManager } from './otp-session-manager';

chromium.use(StealthPlugin());

export interface BotCallbacks {
  onStatusChange: (status: OrderRunStatus, meta?: Record<string, unknown>) => Promise<void>;
  onNotification: (type: string, title: string, message: string) => Promise<void>;
}

export interface OrderRunContext {
  run: OrderRun & {
    card: Card | null;
    giftCard: GiftCard | null;
    accounts: { account: Account }[];
  };
  account: Account;
  coupon: Coupon | null;
}

const CAPTCHA_SELECTORS = [
  'iframe[src*="recaptcha"]',
  'iframe[src*="hcaptcha"]',
  '#captcha',
  '[class*="captcha"]',
  'text=Verify you are human',
];

const ADD_TO_CART_SELECTORS = [
  "xpath=//button[contains(translate(., 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'ADD TO CART')]",
  "xpath=//button[contains(., 'ADD TO CART')]",
  'text=ADD TO CART',
  'text=Add to cart',
];

export class FlipkartCheckoutBot {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;

  constructor(private readonly callbacks: BotCallbacks) {}

  private async randomDelay(minMs = 50, maxMs = 2000): Promise<void> {
    const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
    await this.page?.waitForTimeout(ms);
  }

  private async humanType(selector: string, text: string): Promise<void> {
    const page = this.page!;
    await page.click(selector);
    await this.randomDelay();
    for (const char of text) {
      await page.keyboard.type(char, { delay: Math.random() * 120 + 40 });
    }
  }

  private async detectCaptcha(): Promise<boolean> {
    const page = this.page!;
    for (const selector of CAPTCHA_SELECTORS) {
      try {
        const el = page.locator(selector).first();
        if (await el.isVisible({ timeout: 1500 })) return true;
      } catch {
        // not found
      }
    }
    return false;
  }

  private async handleCaptcha(runId: string, accountEmail: string): Promise<never> {
    await this.callbacks.onStatusChange(OrderRunStatus.CaptchaBlocked);
    await this.callbacks.onNotification(
      'CAPTCHA_BLOCKED',
      'Manual Intervention Required',
      `Captcha detected on account ${accountEmail} during run ${runId}`,
    );
    await prisma.orderRun.update({
      where: { id: runId },
      data: { status: OrderRunStatus.ManualIntervention },
    });
    throw new Error('CAPTCHA_BLOCKED');
  }

  private getChromePath(): string | undefined {
    const env = process.env.CHROME_EXECUTABLE_PATH;
    if (env) return env;
    const candidates = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium-browser',
    ];
    return candidates.find((p) => {
      try {
        const fs = require('node:fs');
        return fs.existsSync(p);
      } catch {
        return false;
      }
    });
  }

  async launch(proxyUrl?: string | null): Promise<void> {
    const executablePath = this.getChromePath();
    this.browser = await chromium.launch({
      headless: process.env.HEADLESS !== 'false',
      executablePath,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-dev-shm-usage',
      ],
    });

    const contextOptions: Parameters<Browser['newContext']>[0] = {
      viewport: { width: 1366, height: 768 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    };

    if (proxyUrl) {
      contextOptions.proxy = { server: proxyUrl };
    }

    this.context = await this.browser.newContext(contextOptions);
    await this.context.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    });
    this.page = await this.context.newPage();
  }

  async close(): Promise<void> {
    await this.context?.close().catch(() => {});
    await this.browser?.close().catch(() => {});
    this.page = null;
    this.context = null;
    this.browser = null;
  }

  async restoreSession(account: Account): Promise<void> {
    if (account.storageState && this.context) {
      await this.context.close();
      this.context = await this.browser!.newContext({
        storageState: account.storageState as BrowserContextOptions['storageState'],
      });
      this.page = await this.context.newPage();
    }
  }

  async saveSession(accountId: string): Promise<void> {
    if (!this.context) return;
    const state = await this.context.storageState();
    await prisma.account.update({
      where: { id: accountId },
      data: { storageState: state as object, lastLoginAt: new Date(), status: 'Active' },
    });
  }

  // ─── Authentication ───────────────────────────────────────────────────────

  async login(ctx: OrderRunContext): Promise<void> {
    const { account, run } = ctx;
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.LoggingIn);

    await page.goto(account.url || 'https://www.flipkart.com', { waitUntil: 'domcontentloaded' });
    await this.randomDelay();

    if (await this.detectCaptcha()) {
      await this.handleCaptcha(run.id, account.email);
    }

    // Flipkart login flow
    await page.click('text=Login').catch(() => page.goto('https://www.flipkart.com/account/login'));
    await this.randomDelay();

    const emailInput =
      "xpath=//input[following-sibling::label[contains(., 'Email') or contains(., 'Mobile')]]";
    await page.waitForSelector(emailInput, { timeout: 15000 });
    await this.humanType(emailInput, account.email);
    await this.randomDelay(300, 800);
    await page.click("xpath=//button[normalize-space()='Request OTP']");

    let otp: string;

    if (account.manualOtp) {
      const sessionId = await otpSessionManager.createSession(account.email, run.id);
      // Dashboard user submits via POST /api/runs/:id/otp/manual
      otp = await otpSessionManager.waitForOtp(sessionId);
    } else {
      const sessionId = await otpSessionManager.createSession(account.email, run.id);
      // APK posts to /api/webhook/otp — worker resumes here
      otp = await otpSessionManager.waitForOtp(sessionId);
    }

    await page.bringToFront();
    const otpInputs = page.locator("xpath=//input[@maxlength='1']");
    const count = await otpInputs.count();
    if (count >= 6) {
      for (let i = 0; i < 6; i++) {
        await otpInputs.nth(i).fill(otp[i]);
        await this.randomDelay(80, 200);
      }
    } else {
      await this.humanType("input[type='tel'], input[autocomplete='one-time-code']", otp);
    }

    await this.randomDelay();
    await page.click("xpath=//button[normalize-space()='Verify']");
    await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});

    if (await this.detectCaptcha()) {
      await this.handleCaptcha(run.id, account.email);
    }

    await this.saveSession(account.id);
  }

  // ─── Cart Injection & Constraints ─────────────────────────────────────────

  async addToCartAndValidate(ctx: OrderRunContext): Promise<{ cartTotal: number; deliveryDate: Date | null }> {
    const { run } = ctx;
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.InCart);

    await page.goto(run.productUrl, { waitUntil: 'domcontentloaded' });
    await this.randomDelay(1000, 2500);

    // Quantity selection
    if (run.quantity > 1) {
      try {
        await page.selectOption('select', String(run.quantity));
      } catch {
        for (let i = 1; i < run.quantity; i++) {
          await page.click('text=+').catch(() => {});
          await this.randomDelay(200, 500);
        }
      }
    }

    let added = false;
    for (const selector of ADD_TO_CART_SELECTORS) {
      try {
        await page.click(selector, { timeout: 5000 });
        added = true;
        break;
      } catch {
        // try next
      }
    }
    if (!added) throw new Error('ADD_TO_CART button not found');

    await page.waitForTimeout(2000);
    await page.goto('https://www.flipkart.com/viewcart', { waitUntil: 'networkidle' }).catch(() => {});

    const cartTotal = await this.scrapeCartTotal();
    const deliveryDate = await this.scrapeEstimatedDelivery();

    await prisma.orderRun.update({
      where: { id: run.id },
      data: {
        cartTotal,
        estimatedDelivery: deliveryDate,
      },
    });

    // Mandatory constraint checks
    if (cartTotal > Number(run.totalPrice)) {
      await this.callbacks.onStatusChange(OrderRunStatus.ConstraintFailed, {
        reason: 'PRICE_EXCEEDED',
        cartTotal,
        maxPrice: Number(run.totalPrice),
      });
      throw new Error(`Cart total ₹${cartTotal} exceeds max ₹${run.totalPrice}`);
    }

    if (run.latestDeliveryDate && deliveryDate && deliveryDate > run.latestDeliveryDate) {
      await this.callbacks.onStatusChange(OrderRunStatus.ConstraintFailed, {
        reason: 'DELIVERY_TOO_LATE',
        deliveryDate: deliveryDate.toISOString(),
        latestAllowed: run.latestDeliveryDate.toISOString(),
      });
      throw new Error(`Delivery ${deliveryDate.toDateString()} exceeds deadline`);
    }

    return { cartTotal, deliveryDate };
  }

  private async scrapeCartTotal(): Promise<number> {
    const page = this.page!;
    const selectors = [
      "xpath=//div[contains(@class,'_2-ixZu') or contains(text(),'Total')]/following-sibling::*",
      "xpath=//span[contains(text(),'Total Amount')]/following::span[contains(text(),'₹')][1]",
      "xpath=//*[contains(text(),'₹')]",
    ];

    for (const sel of selectors) {
      try {
        const text = await page.locator(sel).first().innerText({ timeout: 3000 });
        const match = text.replace(/,/g, '').match(/₹?\s*([\d.]+)/);
        if (match) return parseFloat(match[1]);
      } catch {
        // continue
      }
    }
    throw new Error('Unable to scrape cart total');
  }

  private async scrapeEstimatedDelivery(): Promise<Date | null> {
    const page = this.page!;
    try {
      const text = await page
        .locator("xpath=//*[contains(text(),'Delivery') or contains(text(),'delivery')]")
        .first()
        .innerText({ timeout: 5000 });
      const dateMatch = text.match(/(\d{1,2})\s+(\w{3,9})(?:\s+(\d{4}))?/i);
      if (dateMatch) {
        const [, day, month, year] = dateMatch;
        const parsed = new Date(`${day} ${month} ${year ?? new Date().getFullYear()}`);
        if (!isNaN(parsed.getTime())) return parsed;
      }
    } catch {
      // delivery date optional
    }
    return null;
  }

  // ─── Offers ───────────────────────────────────────────────────────────────

  async applyOffers(ctx: OrderRunContext): Promise<void> {
    const { run, coupon } = ctx;
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.ApplyingOffers);

    if (coupon) {
      try {
        await page.click('text=Apply Coupon').catch(() => page.click('text=Apply coupon'));
        await this.randomDelay();
        await this.humanType("input[placeholder*='coupon' i], input[name*='coupon' i]", coupon.coupon);
        await page.click('text=Apply').catch(() => page.keyboard.press('Enter'));
        await page.waitForTimeout(2000);
      } catch (e) {
        console.warn('Coupon apply failed:', e);
      }
    }

    if (run.superCoinOffer) {
      await page.click("xpath=//label[contains(.,'1 SuperCoin') or contains(.,'1 coin')]").catch(() => {});
      await this.randomDelay();
    } else if (run.superCoin) {
      await page.click("xpath=//label[contains(.,'SuperCoin') and not(contains(.,'1 '))]").catch(() => {});
      await this.randomDelay();
    }
  }

  // ─── Payment Routing ──────────────────────────────────────────────────────

  async processPayment(ctx: OrderRunContext): Promise<void> {
    const { run } = ctx;
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.Payment);

    await page.click('text=Place Order').catch(() => page.click('text=CONTINUE'));
    await this.randomDelay(1000, 2000);

    switch (run.paymentOption) {
      case PaymentOption.COD:
        await this.payCod();
        break;
      case PaymentOption.Card:
        if (!run.card) throw new Error('Card payment selected but no card joined');
        await this.payCard(run.card);
        break;
      case PaymentOption.GiftCard:
        if (!run.giftCard) throw new Error('Gift card payment selected but no gift card joined');
        await this.payGiftCard(run.giftCard);
        break;
    }
  }

  private async payCod(): Promise<void> {
    const page = this.page!;
    await page.click("xpath=//div[contains(text(),'Cash on Delivery') or contains(text(),'Pay on delivery')]").catch(() =>
      page.click('text=Cash on Delivery'),
    );
    await this.randomDelay();
    await page.click('text=Continue').catch(() => page.click('text=CONTINUE'));
  }

  private async payCard(card: Card): Promise<void> {
    const page = this.page!;
    const decrypted = decryptCard(card);

    await page.click("xpath=//div[contains(text(),'Credit') or contains(text(),'Debit') or contains(text(),'Card')]").catch(() =>
      page.click('text=Credit / Debit / ATM Card'),
    );
    await this.randomDelay();

    await this.humanType("input[name*='card' i], input[placeholder*='card number' i]", decrypted.cardNo);
    await this.randomDelay();
    await this.humanType("input[name*='valid' i], input[placeholder*='MM' i]", decrypted.validThru);
    await this.randomDelay();
    await this.humanType("input[name*='cvv' i], input[placeholder*='CVV' i]", decrypted.cvv);

    if (decrypted.cardPassword) {
      await this.humanType("input[name*='password' i]", decrypted.cardPassword);
    }

    await page.click('text=Pay').catch(() => page.click('text=Continue'));
  }

  private async payGiftCard(giftCard: GiftCard): Promise<void> {
    const page = this.page!;
    const decrypted = decryptGiftCard(giftCard);

    await page.click('text=Gift Card').catch(() => page.click("xpath=//div[contains(text(),'Gift Card')]"));
    await this.randomDelay();
    await this.humanType("input[name*='cardNumber' i]", decrypted.giftCardNo);
    await this.humanType("input[name*='pin' i]", decrypted.giftCardPassword);
    await page.click('text=ADD GIFT CARD').catch(() => page.click('text=Apply'));
  }

  // ─── Place Order ──────────────────────────────────────────────────────────

  async placeOrder(ctx: OrderRunContext): Promise<string | null> {
    const page = this.page!;
    await this.callbacks.onStatusChange(OrderRunStatus.PlacingOrder);

    const placeSelectors = [
      'text=Place Order',
      'text=PLACE ORDER',
      "xpath=//button[contains(., 'Place Order')]",
    ];

    for (const sel of placeSelectors) {
      try {
        await page.click(sel, { timeout: 5000 });
        break;
      } catch {
        // continue
      }
    }

    await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});

    // Extract order ID from confirmation page
    const body = await page.locator('body').innerText();
    const orderMatch = body.match(/order\s*(?:id|#)?\s*:?\s*([A-Z0-9]{10,20})/i);
    return orderMatch?.[1] ?? null;
  }

  // ─── Main Execution Loop ──────────────────────────────────────────────────

  async execute(ctx: OrderRunContext): Promise<void> {
    const { run, account } = ctx;

    try {
      await this.launch(account.proxyUrl);
      await this.restoreSession(account);
      await this.login(ctx);
      await this.addToCartAndValidate(ctx);
      await this.applyOffers(ctx);
      await this.processPayment(ctx);
      const orderId = await this.placeOrder(ctx);

      await prisma.orderRun.update({
        where: { id: run.id },
        data: {
          status: OrderRunStatus.Success,
          flipkartOrderId: orderId,
        },
      });
      await this.callbacks.onStatusChange(OrderRunStatus.Success, { orderId });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message !== 'CAPTCHA_BLOCKED') {
        await prisma.orderRun.update({
          where: { id: run.id },
          data: { status: OrderRunStatus.Failed, errorMessage: message },
        });
        await this.callbacks.onStatusChange(OrderRunStatus.Failed, { error: message });
      }
      throw error;
    } finally {
      await this.close();
    }
  }
}
