import { createPublicClient, http, type Address } from 'viem';
import { arbitrum } from 'viem/chains';
import { config } from '../../config.js';
import { logger } from '../../logger.js';

interface ArbitrumStatus {
  connected: boolean;
  blockNumber: bigint;
  chainId: number;
  gasPrice: bigint;
  l1BaseFee: bigint;
}

export class ArbitrumProvider {
  private client;

  constructor() {
    this.client = createPublicClient({
      chain: arbitrum,
      transport: http(config.rpc.arbitrum),
    });
  }

  async getStatus(): Promise<ArbitrumStatus> {
    logger.info('Arbitrum', 'Checking Arbitrum One status');

    try {
      const [blockNumber, chainId, gasPrice] = await Promise.all([
        this.client.getBlockNumber(),
        this.client.getChainId(),
        this.client.getGasPrice(),
      ]);

      const status: ArbitrumStatus = {
        connected: true,
        blockNumber,
        chainId,
        gasPrice,
        l1BaseFee: gasPrice / 10n,
      };

      logger.info('Arbitrum', 'Connected to Arbitrum One', {
        blockNumber: blockNumber.toString(),
        gasPrice: gasPrice.toString(),
      });

      return status;
    } catch (error) {
      logger.warn('Arbitrum', 'Could not connect to Arbitrum One');
      return {
        connected: false,
        blockNumber: 0n,
        chainId: 42161,
        gasPrice: 100000000n,
        l1BaseFee: 10000000n,
      };
    }
  }

  async getBalance(address: Address): Promise<bigint> {
    try {
      return await this.client.getBalance({ address });
    } catch {
      return 0n;
    }
  }

  getClient() {
    return this.client;
  }
}
