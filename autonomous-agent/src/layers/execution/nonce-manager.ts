import { logger } from '../../logger.js';
import { NonceConflictError } from '../../utils/errors.js';

const MAX_IN_FLIGHT = 3;
const STUCK_TX_TIMEOUT_MS = 30_000;

interface NonceSlot {
  nonce: number;
  acquiredAt: number;
  confirmed: boolean;
  txHash: string | null;
}

export class NonceManager {
  private currentNonce: number;
  private slots: Map<number, NonceSlot> = new Map();
  private pendingCount = 0;

  constructor(initialNonce: number = 0) {
    this.currentNonce = initialNonce;
  }

  async acquire(): Promise<number> {
    if (this.pendingCount >= MAX_IN_FLIGHT) {
      logger.warn('NonceManager', `Max in-flight reached (${MAX_IN_FLIGHT}), waiting...`);
      await this.waitForSlot();
    }

    const nonce = this.currentNonce;
    this.currentNonce++;
    this.pendingCount++;

    this.slots.set(nonce, {
      nonce,
      acquiredAt: Date.now(),
      confirmed: false,
      txHash: null,
    });

    logger.debug('NonceManager', `Acquired nonce: ${nonce}`, {
      pending: this.pendingCount,
      total: this.slots.size,
    });

    return nonce;
  }

  confirm(nonce: number, txHash?: string): void {
    const slot = this.slots.get(nonce);
    if (!slot) {
      throw new NonceConflictError(nonce);
    }

    slot.confirmed = true;
    slot.txHash = txHash ?? null;
    this.pendingCount = Math.max(0, this.pendingCount - 1);

    logger.debug('NonceManager', `Confirmed nonce: ${nonce}`, {
      txHash: txHash?.slice(0, 10),
    });
  }

  release(nonce: number): void {
    const slot = this.slots.get(nonce);
    if (slot && !slot.confirmed) {
      this.slots.delete(nonce);
      this.pendingCount = Math.max(0, this.pendingCount - 1);
      logger.debug('NonceManager', `Released nonce: ${nonce}`);
    }
  }

  async escalateRBF(nonce: number): Promise<void> {
    const slot = this.slots.get(nonce);
    if (!slot) return;

    const elapsed = Date.now() - slot.acquiredAt;

    if (elapsed > STUCK_TX_TIMEOUT_MS) {
      logger.warn('NonceManager', `Stuck TX at nonce ${nonce} (${elapsed}ms), escalating RBF`);
      slot.acquiredAt = Date.now();
    }
  }

  checkStuckTransactions(): number[] {
    const stuckNonces: number[] = [];
    const now = Date.now();

    for (const [nonce, slot] of this.slots) {
      if (!slot.confirmed && now - slot.acquiredAt > STUCK_TX_TIMEOUT_MS) {
        stuckNonces.push(nonce);
      }
    }

    if (stuckNonces.length > 0) {
      logger.warn('NonceManager', `Found ${stuckNonces.length} stuck transactions`, {
        nonces: stuckNonces,
      });
    }

    return stuckNonces;
  }

  private async waitForSlot(): Promise<void> {
    const stuckNonces = this.checkStuckTransactions();
    for (const nonce of stuckNonces) {
      this.release(nonce);
    }

    if (this.pendingCount >= MAX_IN_FLIGHT) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  getCurrentNonce(): number {
    return this.currentNonce;
  }

  getPendingCount(): number {
    return this.pendingCount;
  }

  getStatus(): { current: number; pending: number; slots: number } {
    return {
      current: this.currentNonce,
      pending: this.pendingCount,
      slots: this.slots.size,
    };
  }
}
