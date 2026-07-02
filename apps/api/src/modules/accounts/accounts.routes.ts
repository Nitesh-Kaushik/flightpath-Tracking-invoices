import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as accountsController from './accounts.controller';

/** Flipkart Accounts + balance endpoints. Mounted at /api/accounts in app.ts. */
export const accountsRoutes = Router();
accountsRoutes.use(requireAuth);

accountsRoutes.get('/import-template', requirePermission('flipkartAccounts'), accountsController.getImportTemplate);
accountsRoutes.get('/balances', requirePermission('flipkartAccounts'), accountsController.listBalances);
accountsRoutes.post('/refresh-balances', requirePermission('flipkartAccounts'), accountsController.refreshBalances);
accountsRoutes.post('/login', requirePermission('flipkartAccounts'), accountsController.login);
accountsRoutes.get('/', requirePermission('flipkartAccounts'), accountsController.list);
accountsRoutes.get('/export', requirePermission('flipkartAccounts'), accountsController.exportAccounts);
accountsRoutes.post('/', requirePermission('flipkartAccounts'), accountsController.create);
accountsRoutes.patch('/:id', requirePermission('flipkartAccounts'), accountsController.update);
accountsRoutes.delete('/:id', requirePermission('flipkartAccounts'), accountsController.remove);
accountsRoutes.post('/import', requirePermission('flipkartAccounts'), accountsController.importAccounts);
accountsRoutes.post('/sync-otp-keys', requirePermission('flipkartAccounts'), accountsController.syncOtpKeys);
