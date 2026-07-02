/**
 * =============================================================================
 * MODULE: accounts (API)
 * MOUNT: /api/accounts  (see apps/api/src/app.ts)
 *
 * WHAT: Backend for Flipkart Accounts tab + SuperCoins & Wallet balance tab.
 *
 * TEAM — which file to edit:
 *   New endpoint URL        → accounts.routes.ts
 *   Request validation      → accounts.validators.ts
 *   Business rules          → accounts.service.ts
 *   Database queries        → accounts.repository.ts
 *   HTTP status codes only  → accounts.controller.ts
 *
 * Web UI mirror: apps/web/src/features/workspace/accounts/ + supercoins/
 * Team guide:    apps/web/src/features/workspace/TEAM_GUIDE.md
 * =============================================================================
 */
import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as accountsController from './accounts.controller';

export const accountsRoutes = Router();
accountsRoutes.use(requireAuth);

// --- SuperCoins tab (balances) — must login on Accounts tab first ---
accountsRoutes.get('/balances', requirePermission('flipkartAccounts'), accountsController.listBalances);
accountsRoutes.post('/refresh-balances', requirePermission('flipkartAccounts'), accountsController.refreshBalances);

// --- Accounts tab CRUD + login ---
accountsRoutes.get('/import-template', requirePermission('flipkartAccounts'), accountsController.getImportTemplate);
accountsRoutes.post('/login', requirePermission('flipkartAccounts'), accountsController.login);
accountsRoutes.get('/', requirePermission('flipkartAccounts'), accountsController.list);
accountsRoutes.get('/export', requirePermission('flipkartAccounts'), accountsController.exportAccounts);
accountsRoutes.post('/', requirePermission('flipkartAccounts'), accountsController.create);
accountsRoutes.patch('/:id', requirePermission('flipkartAccounts'), accountsController.update);
accountsRoutes.delete('/:id', requirePermission('flipkartAccounts'), accountsController.remove);
accountsRoutes.post('/import', requirePermission('flipkartAccounts'), accountsController.importAccounts);
accountsRoutes.post('/sync-otp-keys', requirePermission('flipkartAccounts'), accountsController.syncOtpKeys);
