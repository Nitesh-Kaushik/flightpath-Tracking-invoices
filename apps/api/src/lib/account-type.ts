import { AccountType } from '@flipkart/database';

/** Normalize CSV values like gmail, gmail_redirect, Gmail Redirect → Prisma enum */
export function normalizeAccountType(raw: unknown): AccountType {
  const key = String(raw ?? 'gmail')
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  if (key === 'gmailredirect') return AccountType.GmailRedirect;
  if (key === 'domainmain') return AccountType.DomainMain;
  return AccountType.Gmail;
}
