import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as tenantsController from './tenants.controller';

export const tenantsRoutes = Router();
tenantsRoutes.use(requireAuth);

tenantsRoutes.get('/', requirePermission('tenants'), tenantsController.list);
tenantsRoutes.post('/', requirePermission('tenants'), tenantsController.create);
tenantsRoutes.patch('/:id', requirePermission('tenants'), tenantsController.update);
tenantsRoutes.post('/:id/renew', requirePermission('tenants'), tenantsController.renew);
tenantsRoutes.delete('/:id', requirePermission('tenants'), tenantsController.remove);
