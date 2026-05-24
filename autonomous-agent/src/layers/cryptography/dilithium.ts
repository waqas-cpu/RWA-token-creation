import { ml_dsa65 } from '@noble/post-quantum/ml-dsa';
import { randomBytes } from 'crypto';
import type { PQKeyPair, PQSignature } from '../../types.js';
import { logger } from '../../logger.js';
import { nowSeconds } from '../../utils/helpers.js';

export class DilithiumSigner {
  private keyPair: PQKeyPair | null = null;

  generateKeys(): PQKeyPair {
    logger.info('Dilithium', 'Generating ML-DSA-65 key pair (FIPS 204)');

    const seed = randomBytes(32);
    const { secretKey, publicKey } = ml_dsa65.keygen(seed);

    this.keyPair = {
      publicKey,
      secretKey,
      algorithm: 'ml-dsa-65',
    };

    logger.info('Dilithium', 'Key pair generated', {
      publicKeySize: publicKey.length,
      secretKeySize: secretKey.length,
    });

    return this.keyPair;
  }

  sign(message: Uint8Array): PQSignature {
    if (!this.keyPair) {
      throw new Error('Dilithium keys not generated. Call generateKeys() first.');
    }

    logger.debug('Dilithium', `Signing message (${message.length} bytes)`);

    const signature = ml_dsa65.sign(this.keyPair.secretKey, message);

    const pqSig: PQSignature = {
      signature,
      publicKey: this.keyPair.publicKey,
      algorithm: 'ML-DSA-65',
      timestamp: nowSeconds(),
    };

    logger.info('Dilithium', 'Message signed', {
      signatureSize: signature.length,
    });

    return pqSig;
  }

  verify(publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean {
    logger.debug('Dilithium', 'Verifying ML-DSA-65 signature');

    const valid = ml_dsa65.verify(publicKey, message, signature);

    logger.info('Dilithium', `Signature verification: ${valid ? 'VALID' : 'INVALID'}`);
    return valid;
  }

  getPublicKey(): Uint8Array {
    if (!this.keyPair) {
      throw new Error('Dilithium keys not generated');
    }
    return this.keyPair.publicKey;
  }
}
