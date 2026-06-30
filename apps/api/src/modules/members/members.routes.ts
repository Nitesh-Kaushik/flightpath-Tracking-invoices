import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as membersController from './members.controller';

export const membersRoutes = Router();
membersRoutes.use(requireAuth);

membersRoutes.get('/', requirePermission('members'), membersController.list);
membersRoutes.post('/', requirePermission('members'), membersController.create);
membersRoutes.patch('/:id', requirePermission('members'), membersController.update);
membersRoutes.patch('/:id/permissions', requirePermission('members'), membersController.updatePermissions);
membersRoutes.patch('/:id/toggle', requirePermission('members'), membersController.toggle);
membersRoutes.delete('/:id', requirePermission('members'), membersController.remove);
