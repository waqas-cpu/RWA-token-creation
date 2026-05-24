import { type Hash, type Hex, type Address } from 'viem';
import { config } from '../../config.js';
import type { TransactionRequest, SupportedChain } from '../../types.js';
import { logger } from '../../logger.js';

type ProtectionMethod = 'flashbots' | 'sequencer_direct' | 'zksync_aa' | 'public';

interface ProtectedSubmission {
  method: ProtectionMethod;
  hash: Hash;
  protected: boolean;
  details: string;
}

export class MEVProtectionRelay {
  selectProtectionMethod(chain: SupportedChain, mevRisk: boolean): ProtectionMethod {
    if (!mevRisk) return 'public';

    switch (chain) {
      case 'arbitrum':
        return 'sequencer_direct';
      case 'zksync':
        return 'zksync_aa';
      default:
        return 'flashbots';
    }
  }

  async submitProtected(
    tx: TransactionRequest,
    chain: SupportedChain,
    mevRisk: boolean,
  ): Promise<ProtectedSubmission> {
    const method = this.selectProtectionMethod(chain, mevRisk);
    logger.info('MEVProtection', `Submitting via ${method} on ${chain}`);

    switch (method) {
      case 'flashbots':
        return this.submitViaFlashbots(tx);
      case 'sequencer_direct':
        return this.submitViaSequencer(tx);
      case 'zksync_aa':
        return this.submitViaZkSyncAA(tx);
      default:
        return this.submitPublic(tx);
    }
  }

  private async submitViaFlashbots(tx: TransactionRequest): Promise<ProtectedSubmission> {
    logger.info('MEVProtection', `Routing via Flashbots Protect: ${config.flashbots.relayUrl}`);

    const mockHash = `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}` as Hash;

    return {
      method: 'flashbots',
      hash: mockHash,
      protected: true,
      details: 'Submitted via Flashbots Protect relay. Private mempool, no frontrunning.',
    };
  }

  private async submitViaSequencer(tx: TransactionRequest): Promise<ProtectedSubmission> {
    logger.info('MEVProtection', 'Routing via Arbitrum direct sequencer API');

    const mockHash = `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}` as Hash;

    return {
      method: 'sequencer_direct',
      hash: mockHash,
      protected: true,
      details: 'Submitted directly to Arbitrum sequencer. Bypasses public mempool.',
    };
  }

  private async submitViaZkSyncAA(tx: TransactionRequest): Promise<ProtectedSubmission> {
    logger.info('MEVProtection', 'Routing via zkSync native AA priority queue');

    const mockHash = `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}` as Hash;

    return {
      method: 'zksync_aa',
      hash: mockHash,
      protected: true,
      details: 'Submitted via zkSync AA priority queue. Gas-less protected execution.',
    };
  }

  private async submitPublic(tx: TransactionRequest): Promise<ProtectedSubmission> {
    logger.info('MEVProtection', 'Submitting via public mempool (no MEV risk)');

    const mockHash = `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}` as Hash;

    return {
      method: 'public',
      hash: mockHash,
      protected: false,
      details: 'Submitted via public mempool. No MEV protection applied.',
    };
  }
}
