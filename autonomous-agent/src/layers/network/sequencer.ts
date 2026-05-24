import { createPublicClient, http } from 'viem';
import { arbitrum } from 'viem/chains';
import { config } from '../../config.js';
import type { SequencerHealth, SupportedChain } from '../../types.js';
import { logger } from '../../logger.js';
import { SequencerDownError } from '../../utils/errors.js';

const HEALTH_CHECK_TIMEOUT_MS = 5000;
const MAX_LATENCY_MS = 100;

export class SequencerInterface {
  private clients = new Map<SupportedChain, ReturnType<typeof createPublicClient>>();

  constructor() {
    this.clients.set(
      'arbitrum',
      createPublicClient({
        chain: arbitrum,
        transport: http(config.rpc.arbitrumSequencer),
      }),
    );

    this.clients.set(
      'zksync',
      createPublicClient({
        chain: arbitrum,
        transport: http(config.rpc.zksync),
      }),
    );
  }

  async checkHealth(chain: SupportedChain): Promise<SequencerHealth> {
    logger.debug('Sequencer', `Health check for ${chain}`);

    const client = this.clients.get(chain);
    if (!client) {
      return { ok: false, latencyMs: 0, reason: `No client for ${chain}` };
    }

    const start = performance.now();

    try {
      await Promise.race([
        client.getBlockNumber(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Health check timeout')), HEALTH_CHECK_TIMEOUT_MS),
        ),
      ]);

      const latencyMs = performance.now() - start;

      const health: SequencerHealth = {
        ok: latencyMs < MAX_LATENCY_MS,
        latencyMs,
        reason: latencyMs >= MAX_LATENCY_MS ? `High latency: ${latencyMs.toFixed(0)}ms` : null,
      };

      logger.debug('Sequencer', `${chain} health: ${health.ok ? 'OK' : 'DEGRADED'}`, {
        latencyMs: Math.round(latencyMs),
      });

      return health;
    } catch (error) {
      const latencyMs = performance.now() - start;
      logger.warn('Sequencer', `${chain} sequencer unreachable`, {
        error: error instanceof Error ? error.message : 'Unknown',
      });

      return {
        ok: false,
        latencyMs,
        reason: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async getHealthyClient(chain: SupportedChain) {
    const health = await this.checkHealth(chain);

    if (!health.ok) {
      logger.warn('Sequencer', `${chain} sequencer degraded, falling back to public RPC`);

      const fallbackUrl = chain === 'arbitrum' ? config.rpc.arbitrum : config.rpc.zksync;
      return createPublicClient({
        chain: arbitrum,
        transport: http(fallbackUrl),
      });
    }

    return this.clients.get(chain)!;
  }

  assertHealthy(health: SequencerHealth, chain: SupportedChain): void {
    if (!health.ok) {
      throw new SequencerDownError(chain, health.reason ?? 'Unknown');
    }
  }
}
