import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as desktopController from './desktop.controller';

export const desktopRoutes = Router();

desktopRoutes.use(requireAuth);
desktopRoutes.get('/bootstrap', desktopController.bootstrap);
desktopRoutes.get('/sync', desktopController.sync);
desktopRoutes.get('/jobs', requirePermission('flipkartAccounts'), desktopController.listJobs);
desktopRoutes.post('/heartbeat', desktopController.heartbeat);
desktopRoutes.post('/jobs/claim', requirePermission('flipkartAccounts'), desktopController.claimJob);
desktopRoutes.post('/jobs/:id/complete', requirePermission('flipkartAccounts'), desktopController.completeJob);
desktopRoutes.post('/persist-account', requirePermission('flipkartAccounts'), desktopController.persistAccount);
