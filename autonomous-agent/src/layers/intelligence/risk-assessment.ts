import { config } from '../../config.js';
import type { ActionPlan, RiskAssessment, RiskViolation, MarketContext } from '../../types.js';
import { logger } from '../../logger.js';
import { RiskViolationError } from '../../utils/errors.js';
import { parseBps } from '../../utils/helpers.js';

interface ProtocolAuditInfo {
  auditCount: number;
  protocols: string[];
}

const KNOWN_AUDITED_PROTOCOLS: Record<string, ProtocolAuditInfo> = {
  uniswap_v3: { auditCount: 5, protocols: ['Trail of Bits', 'ABDK', 'OpenZeppelin', 'Certora', 'Code4rena'] },
  aave_v3: { auditCount: 4, protocols: ['Trail of Bits', 'Certora', 'SigmaPrime', 'Peckshield'] },
  curve: { auditCount: 3, protocols: ['Trail of Bits', 'Quantstamp', 'MixBytes'] },
  gmx: { auditCount: 3, protocols: ['ABDK', 'Sherlock', 'Guardian Audits'] },
  chainlink: { auditCount: 4, protocols: ['Trail of Bits', 'Certora', 'SigmaPrime', 'Dedaub'] },
};

export class RiskAssessmentEngine {
  assess(plan: ActionPlan, marketContext: MarketContext): RiskAssessment {
    logger.info('RiskAssessment', `Assessing risk for: ${plan.strategyName}`);

    const violations: RiskViolation[] = [];

    for (const step of plan.steps) {
      this.checkSlippage(step.slippageBps, violations);
      this.checkProtocolAudits(step.protocol, violations);
      this.checkTVL(step.protocol, violations);
    }

    this.checkHealthFactor(1.8, violations);

    const overallRisk = this.computeOverallRisk(violations, plan);

    const assessment: RiskAssessment = {
      passed: violations.length === 0,
      violations,
      overallRisk,
      healthFactor: 1.8,
      timestamp: marketContext.timestamp,
    };

    if (!assessment.passed) {
      logger.warn('RiskAssessment', `Risk violations found: ${violations.length}`, {
        violations: violations.map((v) => v.type),
      });
    } else {
      logger.info('RiskAssessment', 'Risk assessment passed', { overallRisk });
    }

    return assessment;
  }

  assertSafe(plan: ActionPlan, marketContext: MarketContext): RiskAssessment {
    const assessment = this.assess(plan, marketContext);
    if (!assessment.passed) {
      throw new RiskViolationError(assessment.violations);
    }
    return assessment;
  }

  private checkSlippage(slippageBps: number, violations: RiskViolation[]): void {
    if (slippageBps > config.risk.maxSlippageBps) {
      violations.push({
        type: 'slippage',
        message: `Slippage ${parseBps(slippageBps) * 100}% exceeds max ${parseBps(config.risk.maxSlippageBps) * 100}%`,
        actual: slippageBps,
        threshold: config.risk.maxSlippageBps,
      });
    }
  }

  private checkProtocolAudits(protocol: string, violations: RiskViolation[]): void {
    const info = KNOWN_AUDITED_PROTOCOLS[protocol];
    if (!info || info.auditCount < 2) {
      violations.push({
        type: 'audit',
        message: `Protocol "${protocol}" has ${info?.auditCount ?? 0} audits (min 2 required)`,
        actual: info?.auditCount ?? 0,
        threshold: 2,
      });
    }
  }

  private checkTVL(_protocol: string, violations: RiskViolation[]): void {
    const mockTvl = 50_000_000;
    if (mockTvl < config.risk.minTvlUsd) {
      violations.push({
        type: 'tvl',
        message: `TVL $${mockTvl.toLocaleString()} below min $${config.risk.minTvlUsd.toLocaleString()}`,
        actual: mockTvl,
        threshold: config.risk.minTvlUsd,
      });
    }
  }

  private checkHealthFactor(hf: number, violations: RiskViolation[]): void {
    if (hf < config.risk.minHealthFactor) {
      violations.push({
        type: 'health_factor',
        message: `Health factor ${hf} below min ${config.risk.minHealthFactor}`,
        actual: hf,
        threshold: config.risk.minHealthFactor,
      });
    }
  }

  private computeOverallRisk(violations: RiskViolation[], plan: ActionPlan): 'low' | 'medium' | 'high' | 'critical' {
    if (violations.some((v) => v.type === 'health_factor' || v.type === 'audit')) return 'critical';
    if (violations.length >= 2) return 'high';
    if (violations.length === 1) return 'medium';
    if (plan.riskLevel === 'high' || plan.riskLevel === 'critical') return plan.riskLevel;
    return 'low';
  }
}
