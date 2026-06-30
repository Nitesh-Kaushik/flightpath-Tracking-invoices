import type { Response } from 'express';
import { encrypt } from '@flipkart/automation';
import type { AuthUser } from '../../shared/auth/jwt';
import { sendExcel } from '../../shared/utils/export';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import { assertOwnsRecord } from '../../shared/services/ownership';
import { GiftCardSchema, ImportGiftCardsSchema } from './gift-cards.validators';
import * as giftCardsRepo from './gift-cards.repository';

function maskGiftCard(row: { giftCardNoEnc: string; giftCardPasswordEnc: string; [k: string]: unknown }) {
  const { giftCardNoEnc, giftCardPasswordEnc, ...safe } = row;
  return { ...safe, giftCardNo: '****', giftCardPassword: '****' };
}

export async function listGiftCards(user: AuthUser) {
  const cards = await giftCardsRepo.findGiftCards({ isActive: true, ...ownerScope(user) });
  return cards.map(maskGiftCard);
}

export async function exportGiftCards(user: AuthUser, res: Response) {
  const cards = await giftCardsRepo.findGiftCards(ownerScope(user));
  sendExcel(
    res,
    cards.map(() => ({ gift_card_no: 'ENCRYPTED', gift_card_password: 'ENCRYPTED' })),
    'gift-cards-export.xlsx',
  );
}

export async function createGiftCard(user: AuthUser, body: unknown) {
  const data = GiftCardSchema.parse(body);
  const card = await giftCardsRepo.createGiftCard({
    ownerId: assignOwnerId(user),
    giftCardNoEnc: encrypt(data.giftCardNo),
    giftCardPasswordEnc: encrypt(data.giftCardPassword),
    balance: data.balance ?? undefined,
  });
  return { status: 201 as const, body: maskGiftCard(card) };
}

export async function deleteGiftCard(user: AuthUser, id: string, res: Response) {
  if (!(await assertOwnsRecord(user, 'giftCard', id, res))) return null;
  await giftCardsRepo.deactivateGiftCard(id);
  return { status: 200 as const, body: { deleted: true } };
}

export async function importGiftCards(user: AuthUser, body: unknown) {
  const rows = ImportGiftCardsSchema.parse(body);
  const valid = rows.filter((r) => r.giftCardNo && r.giftCardPassword);
  const ownerId = assignOwnerId(user);
  const results = await giftCardsRepo.createGiftCardsTransaction(
    valid.map((row) => ({
      ownerId,
      giftCardNoEnc: encrypt(row.giftCardNo),
      giftCardPasswordEnc: encrypt(row.giftCardPassword),
      balance: row.balance ?? undefined,
    })),
  );
  return { status: 200 as const, body: { imported: results.length } };
}
