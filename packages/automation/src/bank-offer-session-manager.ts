import { EventEmitter } from 'node:events';

export interface BankOfferOption {
  index: number;
  label: string;
  discount: number;
  bestValue: boolean;
}

interface PendingBankOfferSession {
  orderRunId: string;
  offers: BankOfferOption[];
  resolve: (index: number) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

/**
 * In-memory bridge: bot pauses on product page, UI picks a bank offer, worker resumes.
 */
class BankOfferSessionManager extends EventEmitter {
  private readonly TIMEOUT_MS = Number(process.env.BANK_OFFER_TIMEOUT_MS ?? 180_000);
  private pending = new Map<string, PendingBankOfferSession>();

  getPending(orderRunId: string): BankOfferOption[] | null {
    return this.pending.get(orderRunId)?.offers ?? null;
  }

  waitForSelection(orderRunId: string, offers: BankOfferOption[]): Promise<number> {
    if (offers.length === 0) {
      return Promise.reject(new Error('No bank offers to select'));
    }
    if (offers.length === 1) {
      return Promise.resolve(offers[0].index);
    }

    this.cancel(orderRunId);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(orderRunId);
        const best = [...offers].sort((a, b) => b.discount - a.discount)[0];
        resolve(best.index);
      }, this.TIMEOUT_MS);

      this.pending.set(orderRunId, {
        orderRunId,
        offers,
        resolve,
        reject,
        timer,
      });
    });
  }

  resolveSelection(orderRunId: string, offerIndex: number): { success: boolean; message: string } {
    const session = this.pending.get(orderRunId);
    if (!session) {
      return { success: false, message: 'No pending bank offer selection for this run' };
    }
    if (!session.offers.some((o) => o.index === offerIndex)) {
      return { success: false, message: 'Invalid offer index' };
    }
    clearTimeout(session.timer);
    this.pending.delete(orderRunId);
    session.resolve(offerIndex);
    return { success: true, message: 'Bank offer selected — bot continuing' };
  }

  cancel(orderRunId: string): void {
    const session = this.pending.get(orderRunId);
    if (!session) return;
    clearTimeout(session.timer);
    this.pending.delete(orderRunId);
  }
}

export const bankOfferSessionManager = new BankOfferSessionManager();
