import { parseEther } from 'viem';
import { config } from '../../config.js';
import type { MEVAnalysis, ActionStep } from '../../types.js';
import { logger } from '../../logger.js';

const MEV_TOLERANCE = parseEther(config.risk.mevToleranceEth.toString());

interface SandwichSimResult {
  frontrunGas: bigint;
  backrunGas: bigint;
  attackerProfit: bigint;
  userSlippage: bigint;
}

export class MEVScanner {
  async scan(step: ActionStep): Promise<MEVAnalysis> {
    logger.info('MEVScanner', `Scanning for MEV risk: ${step.action} on ${step.protocol}`);

    const sandwich = this.simulateSandwich(step);

    if (sandwich.attackerProfit > MEV_TOLERANCE) {
      logger.warn('MEVScanner', 'Sandwich attack profitable', {
        attackerProfit: sandwich.attackerProfit.toString(),
        tolerance: MEV_TOLERANCE.toString(),
      });

      return {
        sandwichRisk: true,
        attackerProfit: sandwich.attackerProfit,
        recommendation: 'flashbots',
        details: `Sandwich attack could extract ${sandwich.attackerProfit.toString()} wei. Route via Flashbots Protect.`,
      };
    }

    logger.info('MEVScanner', 'No significant MEV risk detected');

    return {
      sandwichRisk: false,
      attackerProfit: sandwich.attackerProfit,
      recommendation: 'proceed',
      details: 'MEV risk within tolerance. Safe to proceed via public mempool.',
    };
  }

  private simulateSandwich(step: ActionStep): SandwichSimResult {
    const amountIn = BigInt(step.pair.amountIn);
    const slippageBps = BigInt(step.slippageBps);

    const maxExtractable = (amountIn * slippageBps) / 10000n;
    const attackerCapital = parseEther('100');
    const profitRate = 15n;
    const attackerProfit = (maxExtractable * profitRate) / 1000n;

    return {
      frontrunGas: 21000n,
      backrunGas: 21000n,
      attackerProfit,
      userSlippage: maxExtractable,
    };
  }

  scanMock(step: ActionStep): MEVAnalysis {
    logger.info('MEVScanner', `[MOCK] MEV scan for ${step.action}`);

    return {
      sandwichRisk: false,
      attackerProfit: 0n,
      recommendation: 'proceed',
      details: 'Mock scan: no MEV risk detected.',
    };
  }
}
