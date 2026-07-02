/** Flipkart Accounts tab — shared types and constants. Edit UI in sibling components + use-accounts-page.ts. */
export const ACCOUNTS_PAGE_SIZE = 30;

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

export interface LoginResult {
  accountId: string;
  email: string;
  success: boolean;
  error?: string;
}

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

export const emptyAccountForm = (): AccountFormState => ({
  email: '',
  password: '',
  domainEmail: '',
  gmail: '',
  accountType: 'Gmail',
  url: 'https://www.flipkart.com',
  proxyUrl: '',
  manualOtp: false,
  mobile: '',
  otpKey: '',
});
