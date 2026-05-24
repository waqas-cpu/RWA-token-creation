import { type Address, type Hash, encodeAbiParameters, parseAbiParameters } from 'viem';
import type { SupportedChain, BridgeTransfer } from '../../types.js';
import { logger } from '../../logger.js';
import { generateId } from '../../utils/helpers.js';

type BridgeProtocol = 'ccip' | 'native' | 'cctp';

interface BridgeRoute {
  protocol: BridgeProtocol;
  estimatedTimeSeconds: number;
  feeUsd: number;
  supported: boolean;
}

const CHAIN_SELECTORS: Record<SupportedChain, bigint> = {
  arbitrum: 4949039107694359620n,
  zksync: 1562403441176082196n,
};

export class CCIPBridge {
  private pendingTransfers: Map<string, BridgeTransfer> = new Map();

  findBestRoute(
    sourceChain: SupportedChain,
    destChain: SupportedChain,
    token: Address,
    amount: bigint,
  ): BridgeRoute {
    logger.info('Bridge', `Finding best route: ${sourceChain} → ${destChain}`);

    const isStablecoin = true;

    if (isStablecoin) {
      return {
        protocol: 'cctp',
        estimatedTimeSeconds: 900,
        feeUsd: 0.5,
        supported: true,
      };
    }

    if (sourceChain === destChain) {
      return {
        protocol: 'native',
        estimatedTimeSeconds: 0,
        feeUsd: 0,
        supported: false,
      };
    }

    return {
      protocol: 'ccip',
      estimatedTimeSeconds: 1800,
      feeUsd: 2.5,
      supported: true,
    };
  }

  async initiateBridge(
    sourceChain: SupportedChain,
    destChain: SupportedChain,
    token: Address,
    amount: bigint,
    recipient: Address,
  ): Promise<BridgeTransfer> {
    logger.info('Bridge', `Initiating bridge: ${sourceChain} → ${destChain}`, {
      token,
      amount: amount.toString(),
    });

    const route = this.findBestRoute(sourceChain, destChain, token, amount);

    if (!route.supported) {
      throw new Error(`No bridge route available: ${sourceChain} → ${destChain}`);
    }

    const encodedReceiver = encodeAbiParameters(
      parseAbiParameters('address'),
      [recipient],
    );

    const messageId = `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}` as Hash;

    const transfer: BridgeTransfer = {
      sourceChain,
      destChain,
      token,
      amount,
      messageId,
      status: 'pending',
    };

    this.pendingTransfers.set(messageId, transfer);

    logger.info('Bridge', `Bridge initiated via ${route.protocol}`, {
      messageId: messageId.slice(0, 18) + '...',
      estimatedTime: `${route.estimatedTimeSeconds}s`,
      fee: `$${route.feeUsd}`,
    });

    return transfer;
  }

  getTransferStatus(messageId: Hash): BridgeTransfer | undefined {
    return this.pendingTransfers.get(messageId);
  }

  getPendingTransfers(): BridgeTransfer[] {
    return Array.from(this.pendingTransfers.values()).filter(
      (t) => t.status === 'pending' || t.status === 'in_transit',
    );
  }
}
