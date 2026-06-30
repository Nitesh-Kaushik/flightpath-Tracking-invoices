import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as accountsController from './accounts.controller';

export const accountsRoutes = Router();
accountsRoutes.use(requireAuth);

accountsRoutes.get('/', requirePermission('flipkartAccounts'), accountsController.list);
accountsRoutes.get('/export', requirePermission('flipkartAccounts'), accountsController.exportAccounts);
accountsRoutes.post('/', requirePermission('flipkartAccounts'), accountsController.create);
accountsRoutes.patch('/:id', requirePermission('flipkartAccounts'), accountsController.update);
accountsRoutes.delete('/:id', requirePermission('flipkartAccounts'), accountsController.remove);
accountsRoutes.post('/import', requirePermission('flipkartAccounts'), accountsController.importAccounts);
accountsRoutes.post('/sync-otp-keys', requirePermission('flipkartAccounts'), accountsController.syncOtpKeys);
