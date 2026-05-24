import {
  createPublicClient,
  createTestClient,
  http,
} from 'viem';
import { arbitrum } from 'viem/chains';
import { config } from '../../config.js';
import type { SupportedChain } from '../../types.js';
import { logger } from '../../logger.js';

interface ForkState {
  chain: SupportedChain;
  blockNumber: bigint;
  client: ReturnType<typeof createPublicClient>;
  testClient: ReturnType<typeof createTestClient> | null;
  active: boolean;
}

export class ForkStateManager {
  private forks: Map<SupportedChain, ForkState> = new Map();

  async createFork(chain: SupportedChain): Promise<ForkState> {
    logger.info('ForkManager', `Creating fork for ${chain}`);

    const rpcUrl = chain === 'zksync' ? config.rpc.zksync : config.rpc.arbitrum;

    const client = createPublicClient({
      chain: arbitrum,
      transport: http(rpcUrl),
    });

    let blockNumber = 0n;
    try {
      blockNumber = await client.getBlockNumber();
    } catch {
      logger.warn('ForkManager', `Could not fetch block number for ${chain}, using 0`);
    }

    const forkState: ForkState = {
      chain,
      blockNumber,
      client,
      testClient: null,
      active: true,
    };

    this.forks.set(chain, forkState);

    logger.info('ForkManager', `Fork created for ${chain}`, {
      blockNumber: blockNumber.toString(),
    });

    return forkState;
  }

  async createLocalFork(chain: SupportedChain, anvilPort: number): Promise<ForkState> {
    logger.info('ForkManager', `Creating local Anvil fork for ${chain} on port ${anvilPort}`);

    const client = createPublicClient({
      chain: arbitrum,
      transport: http(`http://127.0.0.1:${anvilPort}`),
    });

    const testClient = createTestClient({
      mode: 'anvil',
      transport: http(`http://127.0.0.1:${anvilPort}`),
    });

    let blockNumber = 0n;
    try {
      blockNumber = await client.getBlockNumber();
    } catch {
      logger.warn('ForkManager', 'Anvil not available, using mock fork');
    }

    const forkState: ForkState = {
      chain,
      blockNumber,
      client,
      testClient,
      active: true,
    };

    this.forks.set(chain, forkState);
    return forkState;
  }

  getFork(chain: SupportedChain): ForkState | undefined {
    return this.forks.get(chain);
  }

  getClient(chain: SupportedChain) {
    const fork = this.forks.get(chain);
    if (!fork) {
      const rpcUrl = chain === 'zksync' ? config.rpc.zksync : config.rpc.arbitrum;
      return createPublicClient({
        chain: arbitrum,
        transport: http(rpcUrl),
      });
    }
    return fork.client;
  }

  async destroyFork(chain: SupportedChain): Promise<void> {
    const fork = this.forks.get(chain);
    if (fork) {
      fork.active = false;
      this.forks.delete(chain);
      logger.info('ForkManager', `Fork destroyed for ${chain}`);
    }
  }

  async destroyAll(): Promise<void> {
    for (const chain of this.forks.keys()) {
      await this.destroyFork(chain);
    }
  }
}
