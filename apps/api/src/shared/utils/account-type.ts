/**
 * =============================================================================
 * FILE: account-type.ts
 * MODULE: shared utils (Accounts)
 *
 * Resolves the Accounts table "Type" column for create / import / update:
 *   Gmail | Gmail Redirect | Domain Main | Rediff
 *
 * New joiners:
 *   - Explicit CSV/UI values (gmail, gmail_redirect, domain_main, rediff, webmail)
 *     map via KNOWN below. Legacy "webmail" → Domain Main.
 *   - Bare "Gmail" is a soft default — custom domain / Rediff still win via inference.
 *   - UI labels: apps/web/.../accounts/types.ts → formatAccountType()
 *   - Prisma enum: packages/database/prisma/schema.prisma → enum AccountType
 * =============================================================================
 */
import { AccountType } from '@flipkart/database';

const KNOWN: Record<string, AccountType> = {
  gmail: AccountType.Gmail,
  gmailredirect: AccountType.GmailRedirect,
  domainmain: AccountType.DomainMain,
  rediff: AccountType.Rediff,
  rediffmail: AccountType.Rediff,
  // legacy / mistaken CSV values
  webmail: AccountType.DomainMain,
};

function normalizeKey(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

/** Normalize explicit CSV/UI values like gmail, gmail_redirect, Gmail Redirect → Prisma enum. */
export function normalizeAccountType(raw: unknown): AccountType {
  const key = normalizeKey(raw);
  if (key && KNOWN[key]) return KNOWN[key];
  // Unknown explicit value — fall through to Gmail only when empty; prefer DomainMain for junk like "Webmail" already mapped
  return AccountType.Gmail;
}

/** True if address looks like Gmail / Googlemail. */
export function isGmailAddress(value: string): boolean {
  return /@(gmail|googlemail)\.com$/i.test(String(value ?? '').trim());
}

/** True if address looks like Rediff mail. */
export function isRediffAddress(value: string): boolean {
  return /@([a-z0-9.-]*\.)?rediff(mail)?\.com$/i.test(String(value ?? '').trim());
}

/**
 * Put helper emails in the right columns.
 * - gmail@… never stays in domainEmail (moves to gmail)
 * - custom domains never stay in gmail (moves to domainEmail)
 * - If email itself is Gmail/Domain/Rediff, clear redundant copies of the same address
 */
export function normalizeAccountEmailFields(input: {
  email?: string | null;
  domainEmail?: string | null;
  gmail?: string | null;
}): { email: string; domainEmail: string | null; gmail: string | null } {
  const email = String(input.email ?? '').trim().toLowerCase();
  let domainEmail = String(input.domainEmail ?? '').trim().toLowerCase() || null;
  let gmail = String(input.gmail ?? '').trim().toLowerCase() || null;

  // Swap misfiled columns
  if (domainEmail && isGmailAddress(domainEmail)) {
    if (!gmail) gmail = domainEmail;
    domainEmail = null;
  }
  if (gmail && !isGmailAddress(gmail) && !isRediffAddress(gmail)) {
    if (!domainEmail) domainEmail = gmail;
    gmail = null;
  }
  if (gmail && isRediffAddress(gmail)) {
    // Rediff is not a Gmail helper — drop from gmail column
    gmail = null;
  }

  // Don't duplicate the primary login email into helper columns
  if (domainEmail && domainEmail === email) domainEmail = null;
  if (gmail && gmail === email) gmail = null;

  // Pure Gmail / Rediff / Domain Main rows: helpers usually unused
  if (isGmailAddress(email) && domainEmail && isGmailAddress(domainEmail)) {
    domainEmail = null;
  }

  return { email, domainEmail, gmail };
}

function isGoogleUrl(url: string): boolean {
  return /google\.com|gmail\.com|accounts\.google|mail\.google/i.test(url);
}

function isRediffUrl(url: string): boolean {
  return /rediff(mail)?\.com|mail\.rediff/i.test(url);
}

function inferAccountType(input: {
  email: string;
  domainEmail: string;
  gmail: string;
  url: string;
}): AccountType {
  const { email, domainEmail, gmail, url } = input;

  if (isRediffAddress(email) || isRediffAddress(domainEmail) || isRediffUrl(url)) {
    return AccountType.Rediff;
  }

  const gmailLike = isGmailAddress(email) || isGmailAddress(gmail) || isGoogleUrl(url);

  if (gmailLike) {
    // Gmail Redirect: custom domain_email, or login email is custom with gmail helper field
    const hasCustomDomain =
      (domainEmail && !isGmailAddress(domainEmail) && !isRediffAddress(domainEmail)) ||
      (email && !isGmailAddress(email) && !isRediffAddress(email) && Boolean(gmail));
    if (hasCustomDomain) return AccountType.GmailRedirect;
    return AccountType.Gmail;
  }

  // Custom / corporate domains (and former "Webmail" imports)
  if (email.includes('@') || domainEmail.includes('@')) {
    return AccountType.DomainMain;
  }

  return AccountType.Gmail;
}

/**
 * Resolve account type for create/import/update.
 *
 * Explicit values other than bare "Gmail" always win (UI/CSV chose a type).
 * Bare "Gmail" is treated as a soft default so custom-domain / Rediff / redirect
 * rows are still inferred correctly when the form default was left unchanged.
 *
 * Rules when inferring:
 *   - rediff email or url → Rediff
 *   - gmail/googlemail email or google url → Gmail (or Gmail Redirect if domain_email / redirect pattern)
 *   - custom domain email → Domain Main
 */
export function resolveAccountType(input: {
  accountType?: unknown;
  email?: string | null;
  domainEmail?: string | null;
  gmail?: string | null;
  url?: string | null;
}): AccountType {
  const normalized = normalizeAccountEmailFields({
    email: input.email,
    domainEmail: input.domainEmail,
    gmail: input.gmail,
  });
  const email = normalized.email;
  const domainEmail = normalized.domainEmail ?? '';
  const gmail = normalized.gmail ?? '';
  const url = String(input.url ?? '').trim().toLowerCase();
  const inferred = inferAccountType({ email, domainEmail, gmail, url });

  const explicitKey = normalizeKey(input.accountType);
  if (explicitKey && KNOWN[explicitKey]) {
    // Soft default from create modal / old CSV — allow stronger inference to win
    if (explicitKey === 'gmail' && inferred !== AccountType.Gmail) {
      return inferred;
    }
    return KNOWN[explicitKey];
  }

  return inferred;
}

/** UI label for table display */
export function accountTypeLabel(type: string | AccountType | null | undefined): string {
  switch (type) {
    case AccountType.GmailRedirect:
    case 'GmailRedirect':
    case 'Gmail Redirect':
      return 'Gmail Redirect';
    case AccountType.DomainMain:
    case 'DomainMain':
    case 'Domain Main':
      return 'Domain Main';
    case AccountType.Rediff:
    case 'Rediff':
      return 'Rediff';
    case AccountType.Gmail:
    case 'Gmail':
    default:
      return type ? String(type).replace(/([a-z])([A-Z])/g, '$1 $2') : 'Gmail';
  }
}
