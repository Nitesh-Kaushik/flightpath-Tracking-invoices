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

/**
 * Navigate to the gift card page and wait for it to fully load.
 */
async function navigateToGiftCardPage(page: Page): Promise<void> {
  await page.goto("https://www.flipkart.com/account/giftcard", {
    waitUntil: "networkidle",
    timeout: 60000,
  });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2000);
}

export async function redeemGiftCards(
  page: Page,
  giftCards: GiftCard[]
): Promise<GiftCardResult[]> {
  console.log(`Opening Gift Card page for ${giftCards.length} card(s)...`);

  // Initial navigation to gift card page
  await navigateToGiftCardPage(page);
  console.log("Gift Card page loaded.");

  const results: GiftCardResult[] = [];
  const cardNumberInput = page.locator('input[name="cardNumber"]');
  const pinInput = page.locator("//input[@type='password']");
  const addGiftCardButton = page.locator(
    "//button[@type='submit' and normalize-space()='ADD GIFT CARD TO ACCOUNT']"
  );

  for (const [index, giftCard] of giftCards.entries()) {
    try {
      console.log(`\n--- Adding Gift Card ${index + 1}/${giftCards.length} ---`);

      // Click "ADD A GIFT CARD" to open the popup
      console.log("Clicking 'ADD A GIFT CARD' button...");
      await page.locator("//div[span[normalize-space()='ADD A GIFT CARD']]").click();
      await page.waitForTimeout(1000);

      // Wait for popup inputs
      console.log("Waiting for popup inputs...");
      await cardNumberInput.waitFor({ state: "visible", timeout: 10000 });
      await pinInput.waitFor({ state: "visible", timeout: 10000 });
      console.log("Popup inputs visible.");

      // Fill card details
      await cardNumberInput.fill(giftCard.cardNumber);
      await pinInput.fill(giftCard.pin);
      console.log("Card details filled.");

      // Submit
      console.log("Clicking 'ADD GIFT CARD TO ACCOUNT'...");
      await addGiftCardButton.click();
      console.log("Submitted. Waiting for Flipkart to process...");

      // Wait for processing
      await page.waitForTimeout(3000);

      // Check for error text on page
      const bodyText = await page.locator('body').innerText().catch(() => '');
      const errorMatch = bodyText.match(/(invalid\s+card\s+number|already\s+added|already\s+been\s+added|expired|incorrect|not\s+valid|sorry|could\s+not|please\s+enter)/i);

      if (errorMatch) {
        console.error(`[GiftCardAdd] ❌ Card ${index + 1} FAILED: ${errorMatch[0]}`);
        results.push({
          cardNumber: giftCard.cardNumber,
          success: false,
          error: errorMatch[0],
        });
      } else {
        console.log(`[GiftCardAdd] ✅ Card ${index + 1} added successfully!`);
        results.push({
          cardNumber: giftCard.cardNumber,
          success: true,
        });
      }

      // ─── RELOAD PAGE FOR NEXT CARD ─────────────────────────────────────
      // This ensures a clean state for the next card. The popup auto-closes
      // on success, and reloading resets any error state.
      console.log("Reloading gift card page for next card...");
      await navigateToGiftCardPage(page);
      console.log("Page reloaded.\n");

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[GiftCardAdd] ❌ Card ${index + 1} CRASHED: ${message}`);

      // Try to recover by reloading the page
      try {
        console.log("Attempting to recover by reloading page...");
        await navigateToGiftCardPage(page);
      } catch {
        console.error("Could not recover — page may be in bad state");
      }

      results.push({
        cardNumber: giftCard.cardNumber,
        success: false,
        error: message,
      });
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
