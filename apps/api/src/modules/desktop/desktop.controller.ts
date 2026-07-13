import type { Request, Response, NextFunction } from 'express';
import * as desktopService from './desktop.service';

export async function bootstrap(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await desktopService.getBootstrap(req.user!));
  } catch (err) {
    next(err);
  }
}

export async function sync(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await desktopService.getSync(req.user!));
  } catch (err) {
    next(err);
  }
}
