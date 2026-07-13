/**
 * =============================================================================
 * FILE: types.ts
 * TAB:  Flipkart Accounts
 *
 * Account types (Type column):
 *   Gmail | Gmail Redirect | Domain Main | Rediff
 * Server resolves type from account_type CSV or email/url/domain_email on import.
 * =============================================================================
 */

/** Max accounts shown per page AND max ids sent in one login batch. */
export const ACCOUNTS_PAGE_SIZE = 30;

/** Display labels for Prisma AccountType enum values (empty = auto-detect on server) */
export const ACCOUNT_TYPE_OPTIONS = [
  { value: '', label: 'Auto (from email / URL)' },
  { value: 'Gmail', label: 'Gmail' },
  { value: 'Gmail Redirect', label: 'Gmail Redirect' },
  { value: 'Domain Main', label: 'Domain Main' },
  { value: 'Rediff', label: 'Rediff' },
] as const;

export function formatAccountType(type: string | undefined | null): string {
  if (!type) return '—';
  const map: Record<string, string> = {
    Gmail: 'Gmail',
    GmailRedirect: 'Gmail Redirect',
    'Gmail Redirect': 'Gmail Redirect',
    DomainMain: 'Domain Main',
    'Domain Main': 'Domain Main',
    Rediff: 'Rediff',
  };
  return map[type] ?? type;
}

/** Row shape returned by GET /api/accounts (passwords never included). */
export interface Account {
  id: string;
  email: string;
  domainEmail?: string;
  gmail?: string;
  mobile?: string;
  otpKey?: string;
  url?: string;
  proxyUrl?: string;
  accountType: string;
  status: string;
  manualOtp: boolean;
  lastLoginAt?: string;
}

/** One result from POST /api/accounts/login (per account in batch). */
export interface LoginResult {
  accountId: string;
  email: string;
  success: boolean;
  error?: string;
}

/** Form fields for "New Account" modal — maps to POST /api/accounts body. */
export interface AccountFormState {
  email: string;
  password: string;
  domainEmail: string;
  gmail: string;
  accountType: string;
  url: string;
  proxyUrl: string;
  manualOtp: boolean;
  mobile: string;
  otpKey: string;
}

/** Default empty form when opening "New Account" modal. */
export const emptyAccountForm = (): AccountFormState => ({
  email: '',
  password: '',
  domainEmail: '',
  gmail: '',
  accountType: '',
  url: 'https://www.flipkart.com',
  proxyUrl: '',
  manualOtp: false,
  mobile: '',
  otpKey: '',
});
