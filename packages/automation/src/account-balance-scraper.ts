/**
 * =============================================================================
 * FILE: account-balance-scraper.ts
 * PACKAGE: @flipkart/automation
 *
 * WHAT: Scrapes SuperCoin count + Flipkart wallet from an OPEN Playwright page.
 * CALLED BY: automation-runner.ts after successful login / gift-card add.
 *
 * NOTE (Ritik PR #31): Does NOT launch its own browser or load storageState.
 * Caller must pass a logged-in Page from LoginSession.
 *
 * URLs: /supercoin and /account/wallet
 * Alias: FlipkartSuperCoinScraper (backward compatible export)
 * =============================================================================
 */
import type { Page } from "playwright";

const SUPERCOIN_URL = "https://www.flipkart.com/supercoin";
const WALLET_URL = "https://www.flipkart.com/account/wallet";

export interface AccountBalances {
  superCoinBalance: number;
  walletBalance: number;
}

export class FlipkartAccountBalanceScraper {
  async fetchBalancesFromPage(page: Page): Promise<AccountBalances> {
    const superCoinBalance = await this.scrapeSuperCoins(page);
    const walletBalance = await this.scrapeWallet(page);

    return {
      superCoinBalance,
      walletBalance,
    };
  }

  private async scrapeSuperCoins(page: Page): Promise<number> {
    await page.goto(SUPERCOIN_URL, {
      waitUntil: "domcontentloaded",
    });

    await page.waitForLoadState("networkidle");

    const locator = page.locator(
      'xpath=//div[normalize-space()="SuperCoin Balance"]/parent::div/div[last()]'
    );

    await locator.first().waitFor({
      state: "visible",
      timeout: 20000,
    });

    const coinsText = await locator.first().textContent();
    console.log("SuperCoin:", coinsText);

    const coins = parseInt(coinsText?.replace(/,/g, "").trim() || "0", 10);
    return Number.isNaN(coins) ? 0 : coins;
  }

  private async scrapeWallet(page: Page): Promise<number> {
    await page.goto(WALLET_URL, {
      waitUntil: "domcontentloaded",
    });

    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    // Check if we're on login page (not authenticated)
    const currentUrl = page.url();
    if (currentUrl.includes('account/login')) {
      console.log("[Wallet] Not logged in — skipping wallet scrape, returning 0");
      return 0;
    }

    // Try multiple selectors to find the wallet balance
    const walletSelectors = [
      "xpath=//*[contains(text(), 'Gift Card') or contains(text(), 'GiftCards')]/following-sibling::*[contains(text(), '₹')]",
      "xpath=//span[contains(text(), '₹')]",
      "xpath=//div[contains(text(), 'Gift Card') or contains(text(), 'Wallet')]",
    ];

    for (const selector of walletSelectors) {
      try {
        const locator = page.locator(selector).first();
        if (await locator.isVisible({ timeout: 3000 })) {
          const walletText = await locator.textContent();
          console.log("Wallet balance:", walletText);
          const walletMatch = walletText?.match(/₹?\s*([\d,]+)/);
          if (walletMatch) {
            const wallet = parseInt(walletMatch[1].replace(/,/g, ""), 10);
            if (!Number.isNaN(wallet)) return wallet;
          }
        }
      } catch {
        // continue
      }
    }

    return 0;
  }
}

export { FlipkartAccountBalanceScraper as FlipkartSuperCoinScraper };