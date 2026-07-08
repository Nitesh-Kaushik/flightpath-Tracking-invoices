#!/usr/bin/env node
import { createDecipheriv, scryptSync } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const SALT = 'flipkart-card-v1';

function tryDecrypt(ciphertext, keyName, rawKey) {
  try {
    const buf = Buffer.from(ciphertext, 'base64');
    const iv = buf.subarray(0, IV_LENGTH);
    const authTag = buf.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const data = buf.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
    const decipher = createDecipheriv(ALGORITHM, rawKey, iv);
    decipher.setAuthTag(authTag);
    const result = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    return { success: true, result, keyName };
  } catch {
    return { success: false, keyName };
  }
}

async function main() {
  const keys = [];

  // Key 1: From ENV
  const envKeyStr = process.env.ENCRYPTION_KEY;
  if (envKeyStr) {
    console.log(`ENV ENCRYPTION_KEY value: '${envKeyStr}'`);
    console.log(`ENV ENCRYPTION_KEY length: ${envKeyStr.length}`);
    console.log(`ENV ENCRYPTION_KEY is 64 hex: ${envKeyStr.length === 64 && /^[0-9a-f]+$/i.test(envKeyStr)}`);
    
    if (envKeyStr.length === 64 && /^[0-9a-f]+$/i.test(envKeyStr)) {
      keys.push({ name: 'ENCRYPTION_KEY hex', key: Buffer.from(envKeyStr, 'hex') });
    }
    // Also try the env value directly as raw string via scrypt
    keys.push({ name: 'ENCRYPTION_KEY via scrypt', key: scryptSync(envKeyStr, SALT, 32) });
  }

  // Key 2: Default scrypt
  keys.push({ name: 'default scrypt (dev-only-change-me)', key: scryptSync('dev-only-change-me', SALT, 32) });

  // Key 3: Also try the hex value as a string for scrypt
  if (envKeyStr) {
    keys.push({ name: 'env value as scrypt input', key: scryptSync(envKeyStr, SALT, 32) });
  }

  console.log(`\nTrying ${keys.length} key(s):`);
  keys.forEach(k => console.log(`  - ${k.name}`));

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });
  await client.connect();

  const { rows: accounts } = await client.query(
    `SELECT email, "passwordEnc" FROM "Account" WHERE "passwordEnc" IS NOT NULL AND "passwordEnc" != ''`
  );

  console.log(`\nFound ${accounts.length} account(s) with encrypted passwords\n`);

  for (const account of accounts) {
    const encrypted = account.passwordEnc.startsWith('enc:v1:')
      ? account.passwordEnc.slice(7)
      : account.passwordEnc;

    console.log(`\n${account.email}:`);
    console.log(`  encrypted raw: ${encrypted.substring(0, 30)}...`);

    for (const k of keys) {
      const result = tryDecrypt(encrypted, k.name, k.key);
      if (result.success) {
        console.log(`  ✅ Decrypted with "${k.name}": password length ${result.result.length}, first 3 chars: '${result.result.substring(0, 3)}'`);
        break;
      }
    }
  }

  await client.end();
}

main().catch(e => { console.error('Error:', e); process.exit(1); });