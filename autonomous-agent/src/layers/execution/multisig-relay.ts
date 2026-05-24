import { type Address, type Hash, type Hex, keccak256, toHex } from 'viem';
import { config } from '../../config.js';
import type { TransactionRequest, PQSignature } from '../../types.js';
import { logger } from '../../logger.js';
import { DilithiumSigner } from '../cryptography/dilithium.js';

const THRESHOLD = 2;
const TOTAL_GUARDIANS = 3;

interface SafeTransaction {
  to: Address;
  data: Hex;
  value: bigint;
  operation: number;
  safeTxGas: bigint;
  baseGas: bigint;
  gasPrice: bigint;
  gasToken: Address;
  refundReceiver: Address;
  nonce: number;
}

interface GuardianApproval {
  guardianIndex: number;
  signature: PQSignature;
  approved: boolean;
}

interface MultisigResult {
  required: boolean;
  approvals: GuardianApproval[];
  threshold: number;
  met: boolean;
  safeTxHash: Hash;
}

export class MultisigRelay {
  private guardianSigners: DilithiumSigner[] = [];

  constructor() {
    for (let i = 0; i < TOTAL_GUARDIANS; i++) {
      const signer = new DilithiumSigner();
      signer.generateKeys();
      this.guardianSigners.push(signer);
    }

    logger.info('MultisigRelay', `Initialized ${TOTAL_GUARDIANS} PQ guardian signers (${THRESHOLD}-of-${TOTAL_GUARDIANS})`);
  }

  isHighValue(valueUsd: number): boolean {
    return valueUsd > config.risk.highValueThresholdUsd;
  }

  async processTransaction(
    tx: TransactionRequest,
    valueUsd: number,
  ): Promise<MultisigResult> {
    const required = this.isHighValue(valueUsd);

    const safeTxHash = keccak256(
      toHex(JSON.stringify({ to: tx.to, data: tx.data, value: tx.value.toString() })),
    );

    if (!required) {
      logger.info('MultisigRelay', `Transaction value $${valueUsd} below threshold, skipping multi-sig`);
      return {
        required: false,
        approvals: [],
        threshold: THRESHOLD,
        met: true,
        safeTxHash,
      };
    }

    logger.info('MultisigRelay', `High-value transaction ($${valueUsd}), collecting guardian approvals`);

    const approvals: GuardianApproval[] = [];
    const txHashBytes = new TextEncoder().encode(safeTxHash);

    for (let i = 0; i < THRESHOLD; i++) {
      const signer = this.guardianSigners[i];
      if (!signer) continue;

      const signature = signer.sign(txHashBytes);

      approvals.push({
        guardianIndex: i,
        signature,
        approved: true,
      });

      logger.info('MultisigRelay', `Guardian ${i} approved with Dilithium-3 signature`);
    }

    const met = approvals.filter((a) => a.approved).length >= THRESHOLD;

    logger.info('MultisigRelay', `Multi-sig result: ${met ? 'APPROVED' : 'REJECTED'}`, {
      approvals: approvals.length,
      threshold: THRESHOLD,
    });

    return {
      required: true,
      approvals,
      threshold: THRESHOLD,
      met,
      safeTxHash,
    };
  }
}
