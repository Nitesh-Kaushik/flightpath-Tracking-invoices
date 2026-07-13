import { Router } from 'express';
import { requireAuth } from '../../shared/middleware/auth';
import * as desktopController from './desktop.controller';

export const desktopRoutes = Router();

desktopRoutes.use(requireAuth);
desktopRoutes.get('/bootstrap', desktopController.bootstrap);
desktopRoutes.get('/sync', desktopController.sync);
