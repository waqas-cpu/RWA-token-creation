import { slh_dsa_shake_256s } from '@noble/post-quantum/slh-dsa';
import { randomBytes } from 'crypto';
import type { PQKeyPair, PQSignature } from '../../types.js';
import { logger } from '../../logger.js';
import { nowSeconds } from '../../utils/helpers.js';

export class SPHINCSPlus {
  private keyPair: PQKeyPair | null = null;

  generateKeys(): PQKeyPair {
    logger.info('SPHINCS+', 'Generating SLH-DSA-SHAKE-256s key pair (FIPS 205)');

    const seed = randomBytes(96);
    const { secretKey, publicKey } = slh_dsa_shake_256s.keygen(seed);

    this.keyPair = {
      publicKey,
      secretKey,
      algorithm: 'slh-dsa-shake-256s',
    };

    logger.info('SPHINCS+', 'Key pair generated', {
      publicKeySize: publicKey.length,
      secretKeySize: secretKey.length,
    });

    return this.keyPair;
  }

  signDeployment(bytecodeHash: Uint8Array): PQSignature {
    if (!this.keyPair) {
      throw new Error('SPHINCS+ keys not generated. Call generateKeys() first.');
    }

    logger.info('SPHINCS+', `Signing deployment bytecode hash (${bytecodeHash.length} bytes)`);

    const signature = slh_dsa_shake_256s.sign(this.keyPair.secretKey, bytecodeHash);

    const pqSig: PQSignature = {
      signature,
      publicKey: this.keyPair.publicKey,
      algorithm: 'SLH-DSA-SHAKE-256s',
      timestamp: nowSeconds(),
    };

    logger.info('SPHINCS+', 'Deployment signed', {
      signatureSize: signature.length,
    });

    return pqSig;
  }

  verify(publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean {
    logger.debug('SPHINCS+', 'Verifying SLH-DSA signature');

    const valid = slh_dsa_shake_256s.verify(publicKey, message, signature);

    logger.info('SPHINCS+', `Signature verification: ${valid ? 'VALID' : 'INVALID'}`);
    return valid;
  }

  getPublicKey(): Uint8Array {
    if (!this.keyPair) {
      throw new Error('SPHINCS+ keys not generated');
    }
    return this.keyPair.publicKey;
  }
}
