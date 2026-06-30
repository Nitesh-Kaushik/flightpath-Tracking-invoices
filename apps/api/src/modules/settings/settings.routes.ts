import { Router } from 'express';
import * as settingsController from './settings.controller';

export const settingsRoutes = Router();

settingsRoutes.get('/concurrency', settingsController.getConcurrency);
settingsRoutes.patch('/concurrency', settingsController.updateConcurrency);
settingsRoutes.get('/apk-status', settingsController.getApkStatus);
