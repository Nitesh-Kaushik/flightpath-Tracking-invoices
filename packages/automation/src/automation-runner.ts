/**
 * =============================================================================
 * FILE: automation-runner.ts
 * PACKAGE: @flipkart/automation
 *
 * WHAT: Single entry point for Accounts login + Gift Card add flows.
 * CALLED BY:
 *   - POST /api/accounts/login          → AutomationAction.LOGIN (background)
 *   - POST /api/gift-cards/run-automation → AutomationAction.ADD_GIFT_CARD
 *   - BullMQ supercoin-refresh worker   → AutomationAction.LOGIN (re-login + scrape)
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

export enum AutomationAction {
  LOGIN = 'LOGIN',
  ADD_GIFT_CARD = 'ADD_GIFT_CARD',
}

export interface AutomationRequest {
  accounts: Account[];
  action: AutomationAction;
  giftCardIds?: string[];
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
  const { accounts, action, giftCardIds } = request;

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

          // Save balances to database
          await prisma.account.update({
            where: { id: loginResult.accountId },
            data: {
              superCoinBalance: balances.superCoinBalance,
              superCoinUpdatedAt: new Date(),
              walletBalance: balances.walletBalance,
              walletUpdatedAt: new Date(),
            },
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
    // Gift card add flow: login → add gift cards → scrape balances
    if (!giftCardIds || giftCardIds.length === 0) {
      throw new Error('No gift card IDs provided for ADD_GIFT_CARD action');
    }

    // Fetch and decrypt gift cards from DB
    const giftCardRecords = await prisma.giftCard.findMany({
      where: { id: { in: giftCardIds } },
    });

    const giftCardMap = new Map(giftCardRecords.map((gc) => [gc.id, gc]));

    // Login accounts sequentially
    const loginResults = await loginFlipkartAccounts(accounts);

    for (const loginResult of loginResults) {
      const result: AccountResult = {
        accountId: loginResult.accountId,
        email: loginResult.email,
        loginSuccess: loginResult.success,
        loginError: loginResult.error,
      };

      if (loginResult.success && loginResult.session) {
        // Add gift cards
        const giftCardsToAdd: GiftCard[] = [];
        const giftCardIdToCardNumber = new Map<string, string>();

        for (const gcId of giftCardIds) {
          const record = giftCardMap.get(gcId);
          if (!record) {
            console.warn(`[${loginResult.email}] Gift card ${gcId} not found in DB`);
            continue;
          }
          try {
            const decrypted = decryptGiftCard(record);
            giftCardsToAdd.push({
              cardNumber: decrypted.giftCardNo,
              pin: decrypted.giftCardPassword,
            });
            giftCardIdToCardNumber.set(decrypted.giftCardNo, gcId);
          } catch (err) {
            console.error(`[${loginResult.email}] Failed to decrypt gift card ${gcId}:`, err);
          }
        }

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

          // Save balances to database
          await prisma.account.update({
            where: { id: loginResult.accountId },
            data: {
              superCoinBalance: balances.superCoinBalance,
              superCoinUpdatedAt: new Date(),
              walletBalance: balances.walletBalance,
              walletUpdatedAt: new Date(),
            },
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
