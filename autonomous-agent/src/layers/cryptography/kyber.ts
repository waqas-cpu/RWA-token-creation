import { ml_kem768 } from '@noble/post-quantum/ml-kem';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';
import type { PQKeyPair, KEMEncapsulation } from '../../types.js';
import { logger } from '../../logger.js';

const CHANNEL_INFO = 'defi-agent-v1';

export class KyberKEM {
  private keyPair: PQKeyPair | null = null;

  generateKeys(): PQKeyPair {
    logger.info('Kyber', 'Generating ML-KEM-768 key pair (FIPS 203)');

    const { secretKey, publicKey } = ml_kem768.keygen();

    this.keyPair = {
      publicKey,
      secretKey,
      algorithm: 'ml-kem-768',
    };

    logger.info('Kyber', 'Key pair generated', {
      publicKeySize: publicKey.length,
      secretKeySize: secretKey.length,
    });

    return this.keyPair;
  }

  encapsulate(recipientPublicKey: Uint8Array): KEMEncapsulation {
    logger.debug('Kyber', 'Encapsulating shared secret');

    const { cipherText, sharedSecret } = ml_kem768.encapsulate(recipientPublicKey);

    logger.info('Kyber', 'Shared secret encapsulated', {
      cipherTextSize: cipherText.length,
      sharedSecretSize: sharedSecret.length,
    });

    return { cipherText, sharedSecret };
  }

  decapsulate(cipherText: Uint8Array): Uint8Array {
    if (!this.keyPair) {
      throw new Error('Kyber keys not generated. Call generateKeys() first.');
    }

    logger.debug('Kyber', 'Decapsulating shared secret');

    const sharedSecret = ml_kem768.decapsulate(cipherText, this.keyPair.secretKey);

    logger.info('Kyber', 'Shared secret decapsulated', {
      sharedSecretSize: sharedSecret.length,
    });

    return sharedSecret;
  }

  deriveChannelKey(sharedSecret: Uint8Array): Uint8Array {
    logger.debug('Kyber', 'Deriving AES-256-GCM channel key via HKDF');

    const salt = new Uint8Array(32);
    const key = hkdf(sha256, sharedSecret, salt, CHANNEL_INFO, 32);

    logger.info('Kyber', 'Channel key derived', {
      keySize: key.length,
    });

    return key;
  }

  getPublicKey(): Uint8Array {
    if (!this.keyPair) {
      throw new Error('Kyber keys not generated');
    }
    return this.keyPair.publicKey;
  }
}
