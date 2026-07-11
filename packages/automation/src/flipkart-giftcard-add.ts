import type { Page } from "playwright";

export interface GiftCard {
  cardNumber: string;
  pin: string;
}

export interface GiftCardResult {
  cardNumber: string;
  success: boolean;
  error?: string;
}

// Navigate to gift card page & wait for load
async function navigateToGiftCardPage(page: Page): Promise<void> {
  await page.goto("https://www.flipkart.com/account/giftcard", {
    waitUntil: "networkidle",
    timeout: 60000,
  });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2000);
}

// Try multiple selectors, return first match or null
async function findVisible(page: Page, selectors: string[], timeout = 3000): Promise<any> {
  for (const sel of selectors) {
    const loc = page.locator(sel);
    try {
      await loc.waitFor({ state: "visible", timeout });
      return loc;
    } catch {
      continue;
    }
  }
  return null;
}

export async function redeemGiftCards(
  page: Page,
  giftCards: GiftCard[]
): Promise<GiftCardResult[]> {
  console.log(`Opening Gift Card page for ${giftCards.length} card(s)...`);
  await navigateToGiftCardPage(page);
  console.log("Gift Card page loaded.");

  const results: GiftCardResult[] = [];

  for (const [index, giftCard] of giftCards.entries()) {
    try {
      console.log(`\n--- Adding Gift Card ${index + 1}/${giftCards.length} ---`);

      // Click "ADD A GIFT CARD" to open popup
      console.log("Clicking 'ADD A GIFT CARD' button...");
      const triggerSelectors = [
        "//div[span[normalize-space()='ADD A GIFT CARD']]",
        "//span[normalize-space()='ADD A GIFT CARD']",
        "//button[contains(text(),'ADD A GIFT CARD')]",
      ];
      const trigger = await findVisible(page, triggerSelectors);
      if (!trigger) throw new Error("Could not find 'ADD A GIFT CARD' button");
      await trigger.click();
      await page.waitForTimeout(2000);

      // Find card number input, pin input, and submit button
      const cardInputSelectors = [
        'input[name="cardNumber"]',
        "//input[contains(@placeholder, 'card') or contains(@placeholder, 'Card')]",
        "//input[contains(@name, 'card') or contains(@name, 'Card')]",
        "//div[contains(text(), 'Gift Card Number')]/following-sibling::input",
      ];
      const pinInputSelectors = [
        "//input[@type='password']",
        "//input[contains(@placeholder, 'PIN') or contains(@placeholder, 'pin')]",
        "//input[contains(@name, 'pin') or contains(@name, 'Pin')]",
      ];
      const submitSelectors = [
        "//button[contains(text(),'ADD GIFT CARD')]",
        "//button[@type='submit']",
      ];

      const cardInput = await findVisible(page, cardInputSelectors, 8000);
      if (!cardInput) throw new Error("Could not find gift card number input");
      const pinInput = await findVisible(page, pinInputSelectors, 5000);
      if (!pinInput) throw new Error("Could not find PIN input");
      const submitBtn = await findVisible(page, submitSelectors, 5000);
      if (!submitBtn) throw new Error("Could not find submit button");

      console.log("Popup inputs found. Filling details...");
      await cardInput.fill(giftCard.cardNumber);
      await pinInput.fill(giftCard.pin);
      await submitBtn.click();
      console.log("Submitted. Waiting for result...");

      // Wait for success/error message to appear
      await page.waitForTimeout(3000);

      // Check for error text on page
      const bodyText = await page.locator('body').innerText().catch(() => '');
      const errorMatch = bodyText.match(
        /(invalid\s+card\s+number|already\s+added|already\s+been\s+added|expired|incorrect|not\s+valid|sorry|could\s+not|please\s+enter)/i
      );

      if (errorMatch) {
        console.error(`[GiftCardAdd] ❌ Card ${index + 1} FAILED: ${errorMatch[0]}`);
        results.push({ cardNumber: giftCard.cardNumber, success: false, error: errorMatch[0] });
      } else {
        console.log(`[GiftCardAdd] ✅ Card ${index + 1} added successfully!`);
        results.push({ cardNumber: giftCard.cardNumber, success: true });
      }

      // Reload page for next card (resets popup state)
      console.log("Reloading gift card page for next card...");
      await navigateToGiftCardPage(page);
      console.log("Page reloaded.\n");

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[GiftCardAdd] ❌ Card ${index + 1} CRASHED: ${message}`);

      // Recover by reloading page
      try {
        console.log("Attempting to recover by reloading page...");
        await navigateToGiftCardPage(page);
      } catch {
        console.error("Could not recover — page may be in bad state");
      }

      results.push({ cardNumber: giftCard.cardNumber, success: false, error: message });
    }
  }

  // Summary
  const succeeded = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;
  console.log(`\n========================================`);
  console.log(`[GiftCardAdd] SUMMARY: ${succeeded} succeeded, ${failed} failed out of ${giftCards.length}`);
  console.log(`========================================\n`);

  return results;
}