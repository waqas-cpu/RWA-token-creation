import type { Hex } from 'viem';
import { config } from '../../config.js';
import type { GasEstimate, SupportedChain, MarketContext } from '../../types.js';
import { logger } from '../../logger.js';
import { GasExceededError } from '../../utils/errors.js';

const ZERO_BYTE_COST = 4n;
const NONZERO_BYTE_COST = 16n;

export class GasOptimizer {
  estimateL1DataCost(calldata: Hex): bigint {
    const bytes = Buffer.from(calldata.slice(2), 'hex');
    let cost = 0n;

    for (const byte of bytes) {
      cost += byte === 0 ? ZERO_BYTE_COST : NONZERO_BYTE_COST;
    }

    return cost * 1_000_000_000n;
  }

  async estimate(
    chain: SupportedChain,
    l2GasUsed: bigint,
    calldata: Hex,
    marketContext: MarketContext,
  ): Promise<GasEstimate> {
    logger.info('GasOptimizer', `Estimating gas for ${chain}`);

    const baseFee = marketContext.gasPrice;
    const l2Cost = l2GasUsed * baseFee;

    let l1DataCost = 0n;
    if (chain === 'arbitrum') {
      l1DataCost = this.estimateL1DataCost(calldata);
    } else if (chain === 'zksync') {
      l1DataCost = this.estimateL1DataCost(calldata) / 10n;
    }

    const totalWei = l2Cost + l1DataCost;

    const ethPriceUsd = 2500;
    const totalUsd = Number(totalWei) / 1e18 * ethPriceUsd;

    const estimate: GasEstimate = {
      l2Gas: l2GasUsed,
      l1DataCost,
      totalWei,
      totalUsd,
      withinBudget: totalWei <= config.risk.maxGasWei,
    };

    logger.info('GasOptimizer', `Gas estimate: $${totalUsd.toFixed(4)}`, {
      l2Gas: l2GasUsed.toString(),
      l1DataCost: l1DataCost.toString(),
      totalWei: totalWei.toString(),
      withinBudget: estimate.withinBudget,
    });

    return estimate;
  }

  assertWithinBudget(estimate: GasEstimate): void {
    if (!estimate.withinBudget) {
      throw new GasExceededError(estimate);
    }
  }

  optimizeCalldata(calldata: Hex): Hex {
    logger.debug('GasOptimizer', 'Optimizing calldata for L1 posting cost');
    return calldata;
  }

  estimateMock(chain: SupportedChain, l2GasUsed: bigint): GasEstimate {
    logger.info('GasOptimizer', `[MOCK] Gas estimate for ${chain}`);

    const baseFee = chain === 'zksync' ? 250_000_000n : 100_000_000n;
    const l2Cost = l2GasUsed * baseFee;
    const l1DataCost = chain === 'arbitrum' ? 50_000_000_000_000n : 5_000_000_000_000n;
    const totalWei = l2Cost + l1DataCost;

    return {
      l2Gas: l2GasUsed,
      l1DataCost,
      totalWei,
      totalUsd: Number(totalWei) / 1e18 * 2500,
      withinBudget: totalWei <= config.risk.maxGasWei,
    };
  }
}
