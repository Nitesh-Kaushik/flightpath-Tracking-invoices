import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const SALT = 'flipkart-card-v1';

function deriveKey(secret: string): Buffer {
  const raw = process.env.ENCRYPTION_KEY ?? secret;
  if (raw.length === 64 && /^[0-9a-f]+$/i.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return scryptSync(raw, SALT, 32);
}

export function encrypt(plaintext: string, secret = 'dev-only-change-me'): string {
  const key = deriveKey(secret);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString('base64');
}

export function decrypt(ciphertext: string, secret = 'dev-only-change-me'): string {
  const key = deriveKey(secret);
  const buf = Buffer.from(ciphertext, 'base64');
  const iv = buf.subarray(0, IV_LENGTH);
  const authTag = buf.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const data = buf.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export interface DecryptedCard {
  cardNo: string;
  validThru: string;
  cvv: string;
  cardPassword?: string;
}

export function decryptCard(record: {
  cardNoEnc: string;
  validThruEnc: string;
  cvvEnc: string;
  cardPasswordEnc?: string | null;
}): DecryptedCard {
  return {
    cardNo: decrypt(record.cardNoEnc),
    validThru: decrypt(record.validThruEnc),
    cvv: decrypt(record.cvvEnc),
    cardPassword: record.cardPasswordEnc ? decrypt(record.cardPasswordEnc) : undefined,
  };
}

export interface DecryptedGiftCard {
  giftCardNo: string;
  giftCardPassword: string;
}

export function decryptGiftCard(record: {
  giftCardNoEnc: string;
  giftCardPasswordEnc: string;
}): DecryptedGiftCard {
  return {
    giftCardNo: decrypt(record.giftCardNoEnc),
    giftCardPassword: decrypt(record.giftCardPasswordEnc),
  };
}

const ENC_PREFIX = 'enc:v1:';

export function encryptAccountPassword(plaintext: string): string {
  if (!plaintext) return '';
  return ENC_PREFIX + encrypt(plaintext);
}

export function decryptAccountPassword(account: {
  password?: string | null;
  passwordEnc?: string | null;
}): string {
  if (account.passwordEnc) {
    const raw = account.passwordEnc.startsWith(ENC_PREFIX)
      ? account.passwordEnc.slice(ENC_PREFIX.length)
      : account.passwordEnc;
    return decrypt(raw);
  }
  return account.password ?? '';
}

export function isAccountPasswordEncrypted(account: {
  passwordEnc?: string | null;
}): boolean {
  return Boolean(account.passwordEnc);
}
