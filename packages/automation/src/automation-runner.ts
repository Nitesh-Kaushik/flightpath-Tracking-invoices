/**
 * =============================================================================
 * FILE: automation-runner.ts
 * PACKAGE: @flipkart/automation
 *
 * WHAT: Single entry point for Accounts login + Gift Card add flows.
 * CALLED BY:
 *   - POST /api/accounts/login          → AutomationAction.LOGIN (background / desktop agent)
 *   - POST /api/gift-cards/run-automation → AutomationAction.ADD_GIFT_CARD
 *   - BullMQ / agent REFRESH_BALANCES   → same as LOGIN (re-login + scrape)
 *
 * Checkout + Tracking Sync use FlipkartCheckoutBot / FlipkartTrackingSyncBot
 * (otpSessionManager + Instamail) — do not duplicate login here.
 *
 * LOGIN flow:
 *   1. loginFlipkartAccounts() — sequential, one Chrome window per account
 *   2. Webmail OTP extraction (account password)
 *   3. Save storageState on success
 *   4. Scrape SuperCoin + Wallet from the open page → save to DB
 *   5. Browser stays open (caller / operator closes manually)
 *
 * ADD_GIFT_CARD flow:
 *   login → redeemGiftCards on page → scrape balances
 * =============================================================================
 */
import type { Account } from '@flipkart/database';
import { prisma } from '@flipkart/database';
import { loginFlipkartAccounts, type AccountLoginResult, type LoginSession } from './flipkart-account-login';
import { redeemGiftCards, type GiftCard } from './flipkart-giftcard-add';
import { FlipkartAccountBalanceScraper } from './account-balance-scraper';
import { decryptGiftCard } from './crypto';
import { persistAccountFields } from './persist-account';

export enum AutomationAction {
  LOGIN = 'LOGIN',
  ADD_GIFT_CARD = 'ADD_GIFT_CARD',
}

export interface AutomationRequest {
  accounts: Account[];
  action: AutomationAction;
  giftCardIds?: string[];
  /** Pre-decrypted cards for local agent (no Prisma on PC) */
  giftCards?: GiftCard[];
}

export interface AutomationResult {
  action: AutomationAction;
  accounts: AccountResult[];
}

export interface AccountResult {
  accountId: string;
  email: string;
  loginSuccess: boolean;
  loginError?: string;
  giftCardResults?: GiftCardAddResult[];
  balance?: {
    superCoinBalance: number;
    walletBalance: number;
  };
}

export interface GiftCardAddResult {
  cardNumber: string;
  success: boolean;
  error?: string;
}

/**
 * Main automation orchestrator.
 * Handles LOGIN and ADD_GIFT_CARD actions.
 */
export async function runAutomation(request: AutomationRequest): Promise<AutomationResult> {
  const { accounts, action, giftCardIds, giftCards } = request;

  console.log(`\n========================================`);
  console.log(`[AutomationRunner] Starting ${action} for ${accounts.length} account(s)`);
  console.log(`========================================\n`);

  const accountResults: AccountResult[] = [];

  if (action === AutomationAction.LOGIN) {
    // Login flow - sequential accounts via webmail OTP
    const loginResults = await loginFlipkartAccounts(accounts);

    for (const loginResult of loginResults) {
      const result: AccountResult = {
        accountId: loginResult.accountId,
        email: loginResult.email,
        loginSuccess: loginResult.success,
        loginError: loginResult.error,
      };

      // If login succeeded and we have a session, scrape balances
      if (loginResult.success && loginResult.session) {
        try {
          const scraper = new FlipkartAccountBalanceScraper();
          const balances = await scraper.fetchBalancesFromPage(loginResult.session.page);

          await persistAccountFields(loginResult.accountId, {
            superCoinBalance: balances.superCoinBalance,
            superCoinUpdatedAt: new Date().toISOString(),
            walletBalance: balances.walletBalance,
            walletUpdatedAt: new Date().toISOString(),
          });

          result.balance = balances;
          console.log(`[${loginResult.email}] Balances saved - SuperCoins: ${balances.superCoinBalance}, Wallet: ₹${balances.walletBalance}`);
        } catch (err) {
          console.error(`[${loginResult.email}] Balance scrape failed:`, err instanceof Error ? err.message : String(err));
        }
      }

      accountResults.push(result);
    }
  } 
  else if (action === AutomationAction.ADD_GIFT_CARD) {
    const preloaded = giftCards;
    if ((!giftCardIds || giftCardIds.length === 0) && (!preloaded || preloaded.length === 0)) {
      throw new Error('No gift card IDs or preloaded gift cards provided for ADD_GIFT_CARD action');
    }

    let giftCardsToAddGlobal: GiftCard[] = preloaded ? [...preloaded] : [];
    const giftCardIdToCardNumber = new Map<string, string>();

    if (!preloaded?.length && giftCardIds?.length) {
      const giftCardRecords = await prisma.giftCard.findMany({
        where: { id: { in: giftCardIds } },
      });
      for (const record of giftCardRecords) {
        try {
          const decrypted = decryptGiftCard(record);
          giftCardsToAddGlobal.push({
            cardNumber: decrypted.giftCardNo,
            pin: decrypted.giftCardPassword,
          });
          giftCardIdToCardNumber.set(decrypted.giftCardNo, record.id);
        } catch (err) {
          console.error(`Failed to decrypt gift card ${record.id}:`, err);
        }
      }
    }

    const loginResults = await loginFlipkartAccounts(accounts);

    for (const loginResult of loginResults) {
      const result: AccountResult = {
        accountId: loginResult.accountId,
        email: loginResult.email,
        loginSuccess: loginResult.success,
        loginError: loginResult.error,
      };

      if (loginResult.success && loginResult.session) {
        const giftCardsToAdd = giftCardsToAddGlobal;

        if (giftCardsToAdd.length > 0) {
          console.log(`\n========================================`);
          console.log(`[${loginResult.email}] Starting gift card add process...`);
          console.log(`[${loginResult.email}] Cards to add: ${giftCardsToAdd.length}`);
          console.log(`========================================`);

          try {
            const addResults = await redeemGiftCards(loginResult.session.page, giftCardsToAdd);
            result.giftCardResults = addResults;

            const succeeded = addResults.filter(r => r.success).length;
            const failed = addResults.filter(r => !r.success).length;
            console.log(`\n[${loginResult.email}] Gift Card Add Summary:`);
            console.log(`[${loginResult.email}]   ✅ Success: ${succeeded}`);
            console.log(`[${loginResult.email}]   ❌ Failed: ${failed}`);

            if (failed > 0) {
              console.log(`[${loginResult.email}]   Failed details:`);
              addResults.filter(r => !r.success).forEach(r => {
                console.log(`[${loginResult.email}]     - ${r.cardNumber.slice(0, 4)}****${r.cardNumber.slice(-4)}: ${r.error}`);
              });
            }
          } catch (err) {
            console.error(`[${loginResult.email}] ❌ Gift card add batch failed completely!`);
            console.error(`[${loginResult.email}] ❌ Error:`, err instanceof Error ? err.message : String(err));
            if (err instanceof Error && err.stack) {
              console.error(`[${loginResult.email}] ❌ Stack:`, err.stack);
            }
            result.giftCardResults = [{
              cardNumber: 'batch',
              success: false,
              error: err instanceof Error ? err.message : 'Gift card add failed',
            }];
          }
        }

        // Scrape balances after gift card add
        try {
          const scraper = new FlipkartAccountBalanceScraper();
          const balances = await scraper.fetchBalancesFromPage(loginResult.session.page);

          await persistAccountFields(loginResult.accountId, {
            superCoinBalance: balances.superCoinBalance,
            superCoinUpdatedAt: new Date().toISOString(),
            walletBalance: balances.walletBalance,
            walletUpdatedAt: new Date().toISOString(),
          });

          result.balance = balances;
          console.log(`[${loginResult.email}] Balances saved - SuperCoins: ${balances.superCoinBalance}, Wallet: ₹${balances.walletBalance}`);
        } catch (err) {
          console.error(`[${loginResult.email}] Balance scrape failed:`, err instanceof Error ? err.message : String(err));
        }
      }

      accountResults.push(result);
    }
  }

  console.log(`\n========================================`);
  console.log(`[AutomationRunner] ${action} completed for ${accountResults.length} account(s)`);
  console.log(`========================================\n`);

  return {
    action,
    accounts: accountResults,
  };
}
