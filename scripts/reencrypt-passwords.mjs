#!/usr/bin/env node

// =============================================
// Password Re-encryption Migration Script
// =============================================
// This script fixes the encryption key mismatch.
// It tries to decrypt each passwordEnc with BOTH
// possible keys (hex ENCRYPTION_KEY and scrypt
// fallback), then re-encrypts with the current key.
// =============================================

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const SALT = 'flipkart-card-v1';
const ENC_PREFIX = 'enc:v1:';

// =============================================
// Try to decrypt with a given key
// =============================================
function tryDecrypt(ciphertext, key) {
  try {
    const buf = Buffer.from(ciphertext, 'base64');
    const iv = buf.subarray(0, IV_LENGTH);
    const authTag = buf.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const data = buf.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

// =============================================
// Derive key from secret
// =============================================
function deriveKeys() {
  const keys = [];

  // Key 1: From ENCRYPTION_KEY environment variable (hex)
  const envKey = process.env.ENCRYPTION_KEY;
  if (envKey && envKey.length === 64 && /^[0-9a-f]+$/i.test(envKey)) {
    keys.push({ name: 'ENCRYPTION_KEY (hex)', key: Buffer.from(envKey, 'hex') });
  }

  // Key 2: scrypt fallback with the default secret 'dev-only-change-me'
  keys.push({ name: 'scrypt (dev-only-change-me)', key: scryptSync('dev-only-change-me', SALT, 32) });

  return keys;
}

// =============================================
// Encrypt with current key
// =============================================
function encrypt(plaintext, key) {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString('base64');
}

// =============================================
// Main
// =============================================
async function main() {
  const keys = deriveKeys();
  const currentKey = keys[0]?.key || keys[1].key;

  console.log('========================================');
  console.log('Password Re-encryption Migration');
  console.log('========================================');
  console.log(`Trying ${keys.length} key(s) for decryption:`);
  for (const k of keys) {
    console.log(`  - ${k.name}`);
  }
  console.log(`Using key "${keys[0]?.name || keys[1].name}" for re-encryption`);
  console.log('');

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  await client.connect();

  // Get all accounts that have passwordEnc set
  const { rows: accounts } = await client.query(
    `SELECT id, email, "passwordEnc" FROM "Account" WHERE "passwordEnc" IS NOT NULL AND "passwordEnc" != ''`
  );

  console.log(`Found ${accounts.length} account(s) with encrypted passwords`);
  console.log('');

  let reencrypted = 0;
  let failed = 0;

  for (const account of accounts) {
    const encrypted = account.passwordEnc.startsWith(ENC_PREFIX)
      ? account.passwordEnc.slice(ENC_PREFIX.length)
      : account.passwordEnc;

    let plaintext = null;
    let usedKey = null;

    // Try each key
    for (const k of keys) {
      plaintext = tryDecrypt(encrypted, k.key);
      if (plaintext) {
        usedKey = k.name;
        break;
      }
    }

    if (!plaintext) {
      console.error(`❌ ${account.email} (${account.id}): Could not decrypt with any key`);
      failed++;
      continue;
    }

    // Re-encrypt with current key
    const newEncrypted = ENC_PREFIX + encrypt(plaintext, currentKey);

    await client.query(
      `UPDATE "Account" SET "passwordEnc" = $1 WHERE id = $2`,
      [newEncrypted, account.id]
    );

    console.log(`✅ ${account.email}: Decrypted with "${usedKey}" → Re-encrypted successfully`);
    reencrypted++;
  }

  console.log('');
  console.log('========================================');
  console.log('Summary:');
  console.log(`  Re-encrypted: ${reencrypted}`);
  console.log(`  Failed:       ${failed}`);
  console.log('========================================');

  await client.end();
}

export { main };

// Allow running directly as a script
const isDirectRun = process.argv[1] && process.argv[1].includes('reencrypt-passwords');
if (isDirectRun || process.env.RUN_MIGRATION === 'true') {
  main().catch(err => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}
