import { createPublicClient, http, type Address, defineChain } from 'viem';
import { config } from '../../config.js';
import { logger } from '../../logger.js';

const zksyncEra = defineChain({
  id: 324,
  name: 'zkSync Era',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['https://mainnet.era.zksync.io'] } },
});

interface ZkSyncStatus {
  connected: boolean;
  blockNumber: bigint;
  chainId: number;
  gasPrice: bigint;
}

export class ZkSyncProvider {
  private client;

  constructor() {
    this.client = createPublicClient({
      chain: zksyncEra,
      transport: http(config.rpc.zksync),
    });
  }

  async getStatus(): Promise<ZkSyncStatus> {
    logger.info('zkSync', 'Checking zkSync Era status');

    try {
      const [blockNumber, chainId, gasPrice] = await Promise.all([
        this.client.getBlockNumber(),
        this.client.getChainId(),
        this.client.getGasPrice(),
      ]);

      const status: ZkSyncStatus = {
        connected: true,
        blockNumber,
        chainId,
        gasPrice,
      };

      logger.info('zkSync', 'Connected to zkSync Era', {
        blockNumber: blockNumber.toString(),
        gasPrice: gasPrice.toString(),
      });

      return status;
    } catch (error) {
      logger.warn('zkSync', 'Could not connect to zkSync Era');
      return {
        connected: false,
        blockNumber: 0n,
        chainId: 324,
        gasPrice: 250000000n,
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

  getPaymasterParams(paymasterAddress: Address): {
    paymaster: Address;
    paymasterInput: `0x${string}`;
  } {
    return {
      paymaster: paymasterAddress,
      paymasterInput: '0x' as `0x${string}`,
    };
  }
}
