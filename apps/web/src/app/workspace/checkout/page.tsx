'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

interface AccountOption { email: string }
interface CardOption { id: string; bank: string; cardName: string }
interface GiftCardOption { id: string; giftCardNo: string }

export default function CheckoutPage() {
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [cards, setCards] = useState<CardOption[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCardOption[]>([]);
  const [form, setForm] = useState({
    productUrl: '',
    quantity: 1,
    repeatCount: 1,
    totalPrice: 0,
    accountEmails: '',
    paymentOption: 'COD',
    superCoin: false,
    superCoinOffer: false,
    latestDeliveryDate: '',
    addressFullName: '',
    addressMobile: '',
    pinCode: '',
    locality: '',
    fullAddress: '',
    cardId: '',
    giftCardId: '',
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<AccountOption[]>('/api/accounts').then(setAccounts);
    apiFetch<CardOption[]>('/api/cards').then(setCards);
    apiFetch<GiftCardOption[]>('/api/gift-cards').then(setGiftCards);
  }, []);

  function addAccountEmail(email: string) {
    if (!email) return;
    const current = form.accountEmails.split(',').map((s) => s.trim()).filter(Boolean);
    if (!current.includes(email)) {
      setForm({ ...form, accountEmails: [...current, email].join(', ') });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        accountEmails: form.accountEmails.split(',').map((s) => s.trim()).filter(Boolean),
        totalPrice: Number(form.totalPrice),
        quantity: Number(form.quantity),
        repeatCount: Number(form.repeatCount),
        latestDeliveryDate: form.latestDeliveryDate ? new Date(form.latestDeliveryDate).toISOString() : undefined,
        cardId: form.paymentOption === 'Card' ? form.cardId : undefined,
        giftCardId: form.paymentOption === 'GiftCard' ? form.giftCardId : undefined,
      };
      await apiFetch('/api/order-runs', { method: 'POST', body: JSON.stringify(payload) });
      alert('Order run queued!');
    } catch (err) {
      alert('Failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setSubmitting(false);
    }
  }

  const field = (key: keyof typeof form, label: string, type = 'text') => (
    <label className="block space-y-1">
      <span className="text-sm text-gray-400">{label}</span>
      <input
        type={type}
        value={String(form[key])}
        onChange={(e) => setForm({ ...form, [key]: type === 'checkbox' ? e.target.checked : e.target.value })}
        className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm"
      />
    </label>
  );

  return (
    <div className="max-w-3xl space-y-6">
      <header>
        <h2 className="text-2xl font-semibold">Checkout — Engine Room</h2>
        <p className="text-gray-500 text-sm">Configure and launch an order run</p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        {field('productUrl', 'Product URL')}
        <div className="grid grid-cols-3 gap-4">
          {field('quantity', 'Quantity', 'number')}
          {field('repeatCount', 'Repeat Count', 'number')}
          {field('totalPrice', 'Max Cart Total (₹)', 'number')}
        </div>

        <label className="block space-y-1">
          <span className="text-sm text-gray-400">Account Emails</span>
          <div className="flex gap-2">
            <input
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
          <span className="text-sm text-gray-400">Payment Option</span>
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
            <span className="text-sm text-gray-400">Payment Card</span>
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
          </label>
        )}

        {form.paymentOption === 'GiftCard' && (
          <label className="block space-y-1">
            <span className="text-sm text-gray-400">Gift Card</span>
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

        <div className="flex gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.superCoin} onChange={(e) => setForm({ ...form, superCoin: e.target.checked })} />
            Use SuperCoins
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.superCoinOffer} onChange={(e) => setForm({ ...form, superCoinOffer: e.target.checked })} />
            1-Coin Promo
          </label>
        </div>
        {field('latestDeliveryDate', 'Latest Delivery Date', 'date')}
        <hr className="border-[var(--border)]" />
        <p className="text-sm font-medium text-gray-300">Shipping Address</p>
        {field('addressFullName', 'Full Name')}
        {field('addressMobile', 'Mobile')}
        {field('pinCode', 'PIN Code')}
        {field('locality', 'Locality')}
        {field('fullAddress', 'Full Address')}
        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg py-2.5 text-sm font-medium"
        >
          {submitting ? 'Queuing…' : 'Launch Order Run'}
        </button>
      </form>
    </div>
  );
}
