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

export async function heartbeat(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await desktopService.heartbeat(req.user!, req.body?.label));
  } catch (err) {
    next(err);
  }
}

export async function claimJob(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await desktopService.claimJob(req.user!, req.body?.label));
  } catch (err) {
    next(err);
  }
}

export async function completeJob(req: Request, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id);
    const result = await desktopService.completeJob(req.user!, id, req.body ?? {});
    res.status(result.status).json(result.body);
  } catch (err) {
    next(err);
  }
}

export async function persistAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await desktopService.persistAccount(req.user!, req.body ?? {});
    res.status(result.status).json(result.body);
  } catch (err) {
    next(err);
  }
}

export async function listJobs(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await desktopService.listQueuedJobs(req.user!));
  } catch (err) {
    next(err);
  }
}
