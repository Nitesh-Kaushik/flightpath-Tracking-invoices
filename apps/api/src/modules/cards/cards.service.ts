import type { Response } from 'express';
import { encrypt } from '@flipkart/automation';
import type { AuthUser } from '../../shared/auth/jwt';
import { sendExcel } from '../../shared/utils/export';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import { assertOwnsRecord } from '../../shared/services/ownership';
import { CardSchema, ImportCardsSchema } from './cards.validators';
import * as cardsRepo from './cards.repository';

function maskCard(row: { cardNoEnc: string; validThruEnc: string; cvvEnc: string; cardPasswordEnc?: string | null; [k: string]: unknown }) {
  const { cardNoEnc, validThruEnc, cvvEnc, cardPasswordEnc, ...safe } = row;
  return { ...safe, cardNo: '****', validThru: '**/**', cvv: '***' };
}

export async function listCards(user: AuthUser) {
  const cards = await cardsRepo.findCards({ isActive: true, ...ownerScope(user) });
  return cards.map(maskCard);
}

export async function exportCards(user: AuthUser, res: Response) {
  const cards = await cardsRepo.findCardsForExport(ownerScope(user));
  sendExcel(
    res,
    cards.map((c) => ({
      bank: c.bank,
      card_name: c.cardName,
      card_type: c.cardType,
      card_no: 'ENCRYPTED',
      valid_thru: 'ENCRYPTED',
      cvv: 'ENCRYPTED',
      mobile_no: c.mobileNo,
      corp_id: c.corpId,
      employee_id: c.employeeId,
    })),
    'cards-export.xlsx',
  );
}

export async function createCard(user: AuthUser, body: unknown) {
  const data = CardSchema.parse(body);
  const card = await cardsRepo.createCard({
    ownerId: assignOwnerId(user),
    bank: data.bank,
    cardName: data.cardName,
    cardType: data.cardType,
    cardNoEnc: encrypt(data.cardNo),
    validThruEnc: encrypt(data.validThru),
    cvvEnc: encrypt(data.cvv),
    cardPasswordEnc: data.cardPassword ? encrypt(data.cardPassword) : null,
    mobileNo: data.mobileNo,
    corpId: data.corpId,
    employeeId: data.employeeId,
  });
  return { status: 201 as const, body: maskCard(card) };
}

export async function updateCard(user: AuthUser, id: string, body: unknown, res: Response) {
  if (!(await assertOwnsRecord(user, 'card', id, res))) return null;
  const data = CardSchema.partial().parse(body);
  const update: Record<string, unknown> = { ...data };
  if (data.cardNo) update.cardNoEnc = encrypt(data.cardNo);
  if (data.validThru) update.validThruEnc = encrypt(data.validThru);
  if (data.cvv) update.cvvEnc = encrypt(data.cvv);
  if (data.cardPassword) update.cardPasswordEnc = encrypt(data.cardPassword);
  delete update.cardNo;
  delete update.validThru;
  delete update.cvv;
  delete update.cardPassword;

  const card = await cardsRepo.updateCard(id, update);
  return { status: 200 as const, body: maskCard(card) };
}

export async function deleteCard(user: AuthUser, id: string, res: Response) {
  if (!(await assertOwnsRecord(user, 'card', id, res))) return null;
  await cardsRepo.deactivateCard(id);
  return { status: 200 as const, body: { deleted: true } };
}

export async function importCards(user: AuthUser, body: unknown) {
  const rows = ImportCardsSchema.parse(body);
  const ownerId = assignOwnerId(user);
  const results = await cardsRepo.createCardsTransaction(
    rows.map((row) => ({
      ownerId,
      bank: row.bank,
      cardName: row.cardName,
      cardType: row.cardType,
      cardNoEnc: encrypt(row.cardNo),
      validThruEnc: encrypt(row.validThru),
      cvvEnc: encrypt(row.cvv),
      cardPasswordEnc: row.cardPassword ? encrypt(row.cardPassword) : null,
      mobileNo: row.mobileNo,
      corpId: row.corpId,
      employeeId: row.employeeId,
    })),
  );
  return { status: 200 as const, body: { imported: results.length } };
}
