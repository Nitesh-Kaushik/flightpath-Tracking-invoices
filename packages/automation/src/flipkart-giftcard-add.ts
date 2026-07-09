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

  for (const [index, giftCard] of giftCards.entries()) {
    try {
      console.log(`\n--- Adding Gift Card ${index + 1}/${giftCards.length} ---`);

      // Click "ADD A GIFT CARD" to open the popup — try multiple selectors
      console.log("Clicking 'ADD A GIFT CARD' button...");
      const addGiftCardTrigger = page.locator(
        "//div[span[normalize-space()='ADD A GIFT CARD']]"
      );
      try {
        await addGiftCardTrigger.click({ timeout: 5000 });
      } catch {
        // Fallback: try button directly
        console.log("First selector failed, trying fallback...");
        await page.locator("//span[normalize-space()='ADD A GIFT CARD']").click({ timeout: 5000 });
      }
      await page.waitForTimeout(2000);

      // Debug: log current URL and page content after clicking
      console.log("Current URL after click:", page.url());
      const pageText = await page.locator('body').innerText().catch(() => '');
      const hasPopup = pageText.includes('cardNumber') || pageText.includes('Gift Card Number');
      console.log("Popup detected in page text:", hasPopup);

      // Wait for popup inputs — try multiple selectors
      console.log("Waiting for popup inputs...");
      const cardNumberInput = page.locator('input[name="cardNumber"]');
      const pinInput = page.locator("//input[@type='password']");
      const addGiftCardButton = page.locator("//button[@type='submit']");
      
      try {
        await cardNumberInput.waitFor({ state: "visible", timeout: 8000 });
      } catch {
        // Fallback: try other common gift card input selectors
        console.log("input[name='cardNumber'] not found, trying fallback selectors...");
        const fallbackInputs = [
          "//input[contains(@placeholder, 'card') or contains(@placeholder, 'Card')]",
          "//input[contains(@name, 'card') or contains(@name, 'Card')]",
          "//div[contains(text(), 'Gift Card Number')]/following-sibling::input",
          "//div[contains(text(), 'Card Number')]/following-sibling::input",
        ];
        let found = false;
        for (const sel of fallbackInputs) {
          const loc = page.locator(sel);
          if (await loc.count() > 0) {
            console.log("Found input with fallback selector:", sel);
            await loc.first().fill(giftCard.cardNumber);
            found = true;
            break;
          }
        }
        if (!found) throw new Error('Could not find gift card number input field');
        // Try to find password input
        const fallbackPins = [
          "//input[contains(@placeholder, 'PIN') or contains(@placeholder, 'pin')]",
          "//input[contains(@placeholder, 'password') or contains(@placeholder, 'Password')]",
          "//input[contains(@name, 'pin') or contains(@name, 'Pin')]",
        ];
        for (const sel of fallbackPins) {
          const loc = page.locator(sel);
          if (await loc.count() > 0) {
            await loc.first().fill(giftCard.pin);
            break;
          }
        }
        // Try to find submit button
        const submitBtn = page.locator("//button[@type='submit']");
        if (await submitBtn.count() > 0) {
          await submitBtn.first().click();
        }
        console.log("Used fallback selectors successfully.");
        await page.waitForTimeout(3000);
        // Check result and continue to next iteration
        const bodyText = await page.locator('body').innerText().catch(() => '');
        const errorMatch = bodyText.match(/(invalid\s+card\s+number|already\s+added|already\s+been\s+added|expired|incorrect|not\s+valid|sorry|could\s+not|please\s+enter)/i);
        if (errorMatch) {
          console.error(`[GiftCardAdd] ❌ Card ${index + 1} FAILED: ${errorMatch[0]}`);
          results.push({ cardNumber: giftCard.cardNumber, success: false, error: errorMatch[0] });
        } else {
          console.log(`[GiftCardAdd] ✅ Card ${index + 1} added successfully!`);
          results.push({ cardNumber: giftCard.cardNumber, success: true });
        }
        console.log("Reloading gift card page for next card...");
        await navigateToGiftCardPage(page);
        console.log("Page reloaded.\n");
        continue;
      }
      
      await pinInput.waitFor({ state: "visible", timeout: 5000 });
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
