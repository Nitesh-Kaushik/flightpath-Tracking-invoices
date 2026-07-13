'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Papa from 'papaparse';
import { Upload, Download } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';

interface AccountOption { email: string }
interface CardOption { id: string; bank: string; cardName: string }
interface GiftCardOption { id: string; giftCardNo: string }

function parseApiError(err: unknown): string {
  if (err instanceof ApiError) {
    try {
      const parsed = JSON.parse(err.message) as {
        error?: string;
        details?: { fieldErrors?: Record<string, string[]>; formErrors?: string[] };
      };
      if (parsed.details?.fieldErrors) {
        const parts = Object.entries(parsed.details.fieldErrors)
          .flatMap(([field, msgs]) => msgs.map((m) => `${field}: ${m}`));
        if (parts.length) return parts.join('\n');
      }
      return parsed.error ?? err.message;
    } catch {
      return err.message;
    }
  }
  return err instanceof Error ? err.message : 'Unknown error';
}

/** Clean pasted Flipkart links (BOM/newlines/missing protocol) into a usable URL. */
function normalizeProductUrl(raw: string): string {
  let url = raw
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, '')
    .trim();

  // If user pasted text + URL, keep the first http(s) link
  const embedded = url.match(/https?:\/\/[^\s"'<>]+/i);
  if (embedded) url = embedded[0];

  if (!/^https?:\/\//i.test(url) && /^(www\.)?flipkart\.com\//i.test(url)) {
    url = `https://${url.replace(/^www\./i, 'www.')}`;
  }
  if (!/^https?:\/\//i.test(url) && /^dl\.flipkart\.com\//i.test(url)) {
    url = `https://${url}`;
  }
  if (!/^https?:\/\//i.test(url) && /flipkart\.com/i.test(url)) {
    url = `https://${url.replace(/^\/+/, '')}`;
  }

  return url;
}

function isValidProductUrl(raw: string): boolean {
  const url = normalizeProductUrl(raw);
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (!/^https?:$/i.test(parsed.protocol)) return false;
    // Accept Flipkart product / share / short links; also allow any https URL for flexibility
    return true;
  } catch {
    // Last resort: Flipkart path without perfect URL encoding
    return /^https?:\/\/(www\.)?flipkart\.com\/.+/i.test(url);
  }
}

function validateForm(form: {
  productUrl: string;
  quantity: number;
  repeatCount: number;
  totalPrice: number;
  accountEmails: string;
  addressFullName: string;
  addressMobile: string;
  pinCode: string;
  addressState: string;
  addressCity: string;
  locality: string;
  fullAddress: string;
  paymentOption: string;
  cardId: string;
  giftCardId: string;
  gstNumber: string;
  gstBusinessName: string;
  applyBankOffers: boolean;
  bankName: string;
}): string | null {
  if (!form.productUrl.trim()) return 'Product URL is required';
  if (!isValidProductUrl(form.productUrl)) {
    return 'Product URL must be a Flipkart link starting with https://www.flipkart.com/… — paste the full product page URL';
  }
  if (form.quantity < 1) return 'Quantity must be at least 1';
  if (form.repeatCount < 1) return 'Repeat count must be at least 1';
  if (form.totalPrice <= 0) return 'Max Cart Total must be greater than ₹0';
  const emails = form.accountEmails.split(',').map((s) => s.trim()).filter(Boolean);
  if (emails.length === 0) return 'Select at least one account email';
  if (!form.addressFullName.trim()) return 'Shipping: Full Name is required';
  if (!/^\d{10}$/.test(form.addressMobile.replace(/\s/g, ''))) {
    return 'Shipping: Mobile must be 10 digits';
  }
  if (!/^\d{6}$/.test(form.pinCode.trim())) return 'Shipping: PIN Code must be 6 digits';
  if (!form.addressState.trim()) return 'Shipping: State is required';
  if (!form.addressCity.trim()) return 'Shipping: City is required';
  if (!form.locality.trim()) return 'Shipping: Road / Area / Colony is required';
  if (!form.fullAddress.trim()) return 'Shipping: House / Building is required';
  if (form.paymentOption === 'Card' && !form.cardId) return 'Select a payment card';
  if (form.paymentOption === 'GiftCard' && !form.giftCardId) return 'Select a gift card';
  const gstin = form.gstNumber.trim().toUpperCase();
  if (!gstin) return 'GSTIN is required';
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) {
    return 'GSTIN invalid — use 15 chars e.g. 22AAAAA0000A1Z5';
  }
  if (!form.gstBusinessName.trim()) {
    return 'Business / Legal Name is required';
  }
  if (form.applyBankOffers && !form.bankName.trim()) {
    return 'Bank name is required when Apply bank offers is checked (e.g. Axis, HDFC, SBI)';
  }
  return null;
}

export default function CheckoutPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [cards, setCards] = useState<CardOption[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCardOption[]>([]);
  const [form, setForm] = useState({
    productUrl: '',
    quantity: 1,
    repeatCount: 1,
    totalPrice: 99999,
    accountEmails: '',
    paymentOption: 'COD',
    superCoin: false,
    superCoinOffer: false,
    applyBankOffers: false,
    bankName: '',
    latestDeliveryDate: '',
    addressFullName: '',
    addressMobile: '',
    pinCode: '',
    addressState: '',
    addressCity: '',
    locality: '',
    fullAddress: '',
    cardId: '',
    giftCardId: '',
    gstNumber: '',
    gstBusinessName: '',
    couponCode: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiFetch<AccountOption[]>('/api/accounts').then(setAccounts).catch(() => {});
    apiFetch<CardOption[]>('/api/cards').then(setCards).catch(() => {});
    apiFetch<GiftCardOption[]>('/api/gift-cards').then(setGiftCards).catch(() => {});
  }, []);

  function addAccountEmail(email: string) {
    if (!email) return;
    const current = form.accountEmails.split(',').map((s) => s.trim()).filter(Boolean);
    if (!current.includes(email)) {
      setForm({ ...form, accountEmails: [...current, email].join(', ') });
    }
  }

  async function handleCsvImport(rows: Record<string, unknown>[]) {
    setImporting(true);
    setError(null);
    try {
      const result = await apiFetch<{ created: number; errors: { row: number; error: string }[] }>(
        '/api/order-runs/import',
        { method: 'POST', body: JSON.stringify(rows) },
      );
      if (result.created > 0) {
        router.push('/workspace/processing');
        return;
      }
      const errMsg = result.errors.map((e) => `Row ${e.row}: ${e.error}`).join('\n');
      setError(errMsg || 'No rows were added to queue');
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setImporting(false);
    }
  }

  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (result) => {
        await handleCsvImport(result.data);
        if (fileRef.current) fileRef.current.value = '';
      },
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const validationError = validateForm(form);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        productUrl: normalizeProductUrl(form.productUrl),
        accountEmails: form.accountEmails.split(',').map((s) => s.trim()).filter(Boolean),
        paymentOption: form.paymentOption,
        superCoin: form.superCoin,
        superCoinOffer: form.superCoinOffer,
        applyBankOffers: form.applyBankOffers,
        bankName: form.applyBankOffers ? form.bankName.trim() : undefined,
        addressFullName: form.addressFullName.trim(),
        addressMobile: form.addressMobile.replace(/\s/g, ''),
        pinCode: form.pinCode.trim(),
        addressState: form.addressState.trim(),
        addressCity: form.addressCity.trim(),
        locality: form.locality.trim(),
        fullAddress: form.fullAddress.trim(),
        totalPrice: Number(form.totalPrice),
        quantity: Number(form.quantity),
        repeatCount: Number(form.repeatCount),
        latestDeliveryDate: form.latestDeliveryDate
          ? new Date(form.latestDeliveryDate).toISOString()
          : undefined,
        gstNumber: form.gstNumber.trim().toUpperCase(),
        gstBusinessName: form.gstBusinessName.trim(),
        couponCode: form.couponCode.trim() || undefined,
        cardId: form.paymentOption === 'Card' ? form.cardId : undefined,
        giftCardId: form.paymentOption === 'GiftCard' ? form.giftCardId : undefined,
      };

      const run = await apiFetch<{ id: string }>('/api/order-runs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      router.push(`/workspace/processing?added=${run.id}`);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  const field = (
    key: keyof typeof form,
    label: string,
    opts: { type?: string; required?: boolean; min?: number; placeholder?: string } = {},
  ) => (
    <label className="block space-y-1">
      <span className="text-sm text-slate-500">
        {label}
        {opts.required && <span className="text-red-400"> *</span>}
      </span>
      <input
        type={opts.type ?? 'text'}
        required={opts.required}
        min={opts.min}
        placeholder={opts.placeholder}
        value={String(form[key])}
        onChange={(e) =>
          setForm({
            ...form,
            [key]:
              opts.type === 'checkbox'
                ? e.target.checked
                : opts.type === 'number'
                  ? Number(e.target.value)
                  : e.target.value,
          })
        }
        className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
      />
    </label>
  );

  return (
    <div className="max-w-3xl space-y-6">
      <header>
        <h2 className="text-2xl font-semibold">Checkout</h2>
        <p className="text-slate-500 text-sm">
          1) Fill all details here (use exact product URL for color/variant) → 2) Processing Orders → Run →
          3) Bot fills email, you enter OTP manually → 4) Opens your product URL → 5) Applies bank offer by name → checkout.
        </p>
      </header>

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 whitespace-pre-wrap">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <label className="block space-y-1">
          <span className="text-sm text-slate-500">
            Product URL (exact color &amp; variant link)<span className="text-red-400"> *</span>
          </span>
          <textarea
            required
            rows={3}
            placeholder="https://www.flipkart.com/realme-p4x-5g-lake-green-128-gb/p/..."
            value={form.productUrl}
            onChange={(e) => setForm({ ...form, productUrl: e.target.value })}
            onBlur={() =>
              setForm((prev) => ({
                ...prev,
                productUrl: normalizeProductUrl(prev.productUrl) || prev.productUrl,
              }))
            }
            className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm font-mono break-all"
          />
        </label>
        <p className="text-xs text-slate-500 -mt-2">
          Paste the full Flipkart product URL (must include https://www.flipkart.com/…). Short/partial fragments will be rejected.
        </p>

        <div className="grid grid-cols-3 gap-4">
          {field('quantity', 'Quantity', { type: 'number', required: true, min: 1 })}
          {field('repeatCount', 'Repeat Count', { type: 'number', required: true, min: 1 })}
          {field('totalPrice', 'Max Cart Total (₹)', { type: 'number', required: true, min: 1 })}
        </div>

        <label className="block space-y-1">
          <span className="text-sm text-slate-500">Account Emails <span className="text-red-400">*</span></span>
          <div className="flex gap-2">
            <input
              required
              value={form.accountEmails}
              onChange={(e) => setForm({ ...form, accountEmails: e.target.value })}
              placeholder="comma-separated or pick below"
              className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
            />
            <select
              defaultValue=""
              onChange={(e) => { addAccountEmail(e.target.value); e.target.value = ''; }}
              className="bg-[var(--surface)] border border-[var(--border)] rounded-lg px-2 py-2 text-sm max-w-[180px]"
            >
              <option value="">+ Add account</option>
              {accounts.map((a) => (
                <option key={a.email} value={a.email}>{a.email}</option>
              ))}
            </select>
          </div>
        </label>

        <label className="block space-y-1">
          <span className="text-sm text-slate-500">Payment Option</span>
          <select
            value={form.paymentOption}
            onChange={(e) => setForm({ ...form, paymentOption: e.target.value })}
            className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
          >
            <option value="COD">COD</option>
            <option value="Card">Card</option>
            <option value="GiftCard">Gift Card</option>
          </select>
        </label>

        {form.paymentOption === 'Card' && (
          <label className="block space-y-1">
            <span className="text-sm text-slate-500">Payment Card <span className="text-red-400">*</span></span>
            <select
              value={form.cardId}
              onChange={(e) => setForm({ ...form, cardId: e.target.value })}
              className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
              required
            >
              <option value="">Select card</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>{c.bank} — {c.cardName}</option>
              ))}
            </select>
            {cards.length === 0 && (
              <p className="text-xs text-amber-400">Import cards under Management → Cards first</p>
            )}
          </label>
        )}

        {form.paymentOption === 'GiftCard' && (
          <label className="block space-y-1">
            <span className="text-sm text-slate-500">Gift Card <span className="text-red-400">*</span></span>
            <select
              value={form.giftCardId}
              onChange={(e) => setForm({ ...form, giftCardId: e.target.value })}
              className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
              required
            >
              <option value="">Select gift card</option>
              {giftCards.map((g) => (
                <option key={g.id} value={g.id}>{g.giftCardNo}</option>
              ))}
            </select>
          </label>
        )}

        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.superCoin} onChange={(e) => setForm({ ...form, superCoin: e.target.checked })} />
            Use SuperCoins (auto if savings ≥ ₹100)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.superCoinOffer} onChange={(e) => setForm({ ...form, superCoinOffer: e.target.checked })} />
            1 SuperCoin deal (≥ ₹100 off)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.applyBankOffers} onChange={(e) => setForm({ ...form, applyBankOffers: e.target.checked })} />
            Apply bank offer on product page (matches Bank Name below)
          </label>
        </div>

        {form.applyBankOffers && (
          field('bankName', 'Bank Name (for offer Apply button)', {
            required: true,
            placeholder: 'Axis, HDFC, SBI, Flipkart Axis, Paytm UPI…',
          })
        )}

        {field('couponCode', 'Coupon Code (optional)', { placeholder: 'SAVE10' })}
        {field('latestDeliveryDate', 'Latest Delivery Date', { type: 'date' })}

        <hr className="border-[var(--border)]" />
        <p className="text-sm font-medium text-slate-700">
          Delivery Address <span className="text-red-400">*</span>
          <span className="block text-xs font-normal text-slate-500 mt-0.5">
            Same fields as Flipkart &quot;Add delivery address&quot; — bot fills these automatically.
          </span>
        </p>
        {field('addressFullName', 'Full Name', { required: true })}
        {field('addressMobile', 'Phone (10 digits)', { required: true, placeholder: '9876543210' })}
        <div className="grid grid-cols-3 gap-4">
          {field('pinCode', 'Pincode', { required: true, placeholder: '132001' })}
          {field('addressState', 'State', { required: true, placeholder: 'Haryana' })}
          {field('addressCity', 'City', { required: true, placeholder: 'Karnal' })}
        </div>
        {field('fullAddress', 'House No. / Building Name', { required: true, placeholder: 'PP Automobile, Part 1, Sector 14' })}
        {field('locality', 'Road / Area / Colony', { required: true, placeholder: 'Sector 14, Karnal' })}

        <hr className="border-[var(--border)]" />
        <p className="text-sm font-medium text-slate-700">GST Invoice <span className="text-red-600">*</span></p>
        {field('gstNumber', 'GSTIN', { required: true, placeholder: '22AAAAA0000A1Z5' })}
        {field('gstBusinessName', 'Business / Legal Name', { required: true, placeholder: 'Registered business name' })}

        <div className="flex flex-wrap gap-2 pt-2">
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleCsvFile} />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-[var(--border)] hover:bg-slate-100 disabled:opacity-50"
          >
            <Upload size={14} />
            {importing ? 'Importing…' : 'Import CSV'}
          </button>
          <a
            href="/samples/sample_orders.csv"
            download
            className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-[var(--border)] hover:bg-slate-100"
          >
            <Download size={14} />
            Sample CSV
          </a>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 rounded-lg py-2.5 text-sm font-medium"
        >
          {submitting ? 'Adding to queue…' : 'Add to Processing Queue'}
        </button>
        <p className="text-xs text-slate-500 text-center">
          Order appears as <strong>Pending</strong> on Processing Orders. Select and click <strong>Run</strong> to start the bot.
        </p>
      </form>
    </div>
  );
}
