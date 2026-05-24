import { sha256 } from '@noble/hashes/sha256';
import { logger } from '../../logger.js';
import { bytesToHex, hexToBytes } from '../../utils/helpers.js';
import type { Hex } from 'viem';

interface ComplianceWitness {
  positionSize: bigint;
  riskThreshold: bigint;
}

interface ComplianceProof {
  proof: Hex;
  publicInputs: {
    complianceHash: Hex;
  };
  verified: boolean;
  generationTimeMs: number;
}

export class ZKProofEngine {
  generateComplianceProof(witness: ComplianceWitness): ComplianceProof {
    logger.info('ZKProofs', 'Generating compliance proof');
    const start = performance.now();

    const positionBytes = this.bigintToBytes(witness.positionSize);
    const thresholdBytes = this.bigintToBytes(witness.riskThreshold);

    const preimage = new Uint8Array([...positionBytes, ...thresholdBytes]);
    const complianceHash = sha256(preimage);

    const valid = witness.positionSize <= witness.riskThreshold;

    if (!valid) {
      logger.warn('ZKProofs', 'Position exceeds risk threshold — proof will fail verification');
    }

    const mockProof = this.generateMockProof(complianceHash, valid);

    const elapsed = performance.now() - start;

    const proof: ComplianceProof = {
      proof: bytesToHex(mockProof),
      publicInputs: {
        complianceHash: bytesToHex(complianceHash),
      },
      verified: valid,
      generationTimeMs: elapsed,
    };

    logger.info('ZKProofs', `Proof generated in ${elapsed.toFixed(1)}ms`, {
      verified: valid,
      complianceHash: proof.publicInputs.complianceHash.slice(0, 18) + '...',
    });

    return proof;
  }

  verifyComplianceProof(proof: ComplianceProof): boolean {
    logger.info('ZKProofs', 'Verifying compliance proof');

    const proofBytes = hexToBytes(proof.proof);
    if (proofBytes.length < 32) {
      logger.warn('ZKProofs', 'Invalid proof length');
      return false;
    }

    const marker = proofBytes.slice(0, 4);
    const isValid = marker[0] === 0xba && marker[1] === 0xad && marker[2] === 0xf0 && marker[3] === 0x0d;

    logger.info('ZKProofs', `Proof verification: ${isValid ? 'VALID' : 'INVALID'}`);
    return isValid;
  }

  private generateMockProof(complianceHash: Uint8Array, valid: boolean): Uint8Array {
    const proof = new Uint8Array(128);

    if (valid) {
      proof[0] = 0xba;
      proof[1] = 0xad;
      proof[2] = 0xf0;
      proof[3] = 0x0d;
    }

    proof.set(complianceHash.slice(0, 32), 4);

    for (let i = 36; i < 128; i++) {
      proof[i] = Math.floor(Math.random() * 256);
    }

    return proof;
  }

  private bigintToBytes(value: bigint): Uint8Array {
    const hex = value.toString(16).padStart(64, '0');
    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }
}
