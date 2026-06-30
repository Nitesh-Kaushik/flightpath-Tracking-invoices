import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import * as invoicesService from './invoices.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json(await invoicesService.listInvoices(req.user!));
});

export const parse = asyncHandler(async (req: Request, res: Response) => {
  const files = req.files as Express.Multer.File[];
  const result = await invoicesService.parseInvoices(req.user!, files);
  if (result.status === 400) {
    res.status(400).json(result.body);
    return;
  }
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=invoices-parsed.xlsx');
  res.send(result.excel);
});
