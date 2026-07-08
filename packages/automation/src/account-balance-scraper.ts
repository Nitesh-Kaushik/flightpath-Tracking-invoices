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
          console.log("Wallet balance text found:", walletText);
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

    // Fallback: get the entire body text and find wallet-related amounts
    const bodyText = await page.locator('body').innerText().catch(() => '');
    console.log("Wallet page body sample:", bodyText.substring(0, 500));

    // Look for patterns like "₹0" or "Gift Cards₹0" or "Wallet Balance: ₹X"
    const amountMatch = bodyText.match(/(?:wallet|gift\s*card|balance)[^₹]*₹?\s*([\d,]+)/i);
    if (amountMatch) {
      const parsed = parseInt(amountMatch[1].replace(/,/g, ""), 10);
      if (!Number.isNaN(parsed)) return parsed;
    }

    // Last resort: find any ₹ amount
    const anyAmount = bodyText.match(/₹\s*([\d,]+)/);
    if (anyAmount) {
      const parsed = parseInt(anyAmount[1].replace(/,/g, ""), 10);
      if (!Number.isNaN(parsed)) return parsed;
    }

    return 0;
  }
}

export { FlipkartAccountBalanceScraper as FlipkartSuperCoinScraper };