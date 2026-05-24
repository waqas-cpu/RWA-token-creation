import type { RiskViolation, GasEstimate, MEVAnalysis } from '../types.js';

export class AgentError extends Error {
  constructor(
    message: string,
    public readonly module: string,
    public readonly code: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AgentError';
  }
}

export class RiskViolationError extends AgentError {
  constructor(public readonly violations: RiskViolation[]) {
    const summary = violations.map((v) => `${v.type}: ${v.message}`).join('; ');
    super(`Risk violations: ${summary}`, 'risk', 'RISK_VIOLATION', { violations });
    this.name = 'RiskViolationError';
  }
}

export class SimulationFailedError extends AgentError {
  constructor(reason: string) {
    super(`Simulation failed: ${reason}`, 'simulation', 'SIM_FAILED', { reason });
    this.name = 'SimulationFailedError';
  }
}

export class GasExceededError extends AgentError {
  constructor(estimate: GasEstimate) {
    super(
      `Gas budget exceeded: ${estimate.totalWei.toString()} wei`,
      'gas',
      'GAS_EXCEEDED',
      { totalWei: estimate.totalWei.toString(), totalUsd: estimate.totalUsd },
    );
    this.name = 'GasExceededError';
  }
}

export class MEVRiskError extends AgentError {
  constructor(analysis: MEVAnalysis) {
    super(
      `MEV risk detected: ${analysis.details}`,
      'mev',
      'MEV_RISK',
      { attackerProfit: analysis.attackerProfit.toString(), recommendation: analysis.recommendation },
    );
    this.name = 'MEVRiskError';
  }
}

export class SequencerDownError extends AgentError {
  constructor(chain: string, reason: string) {
    super(`Sequencer down on ${chain}: ${reason}`, 'sequencer', 'SEQ_DOWN', { chain, reason });
    this.name = 'SequencerDownError';
  }
}

export class NonceConflictError extends AgentError {
  constructor(nonce: number) {
    super(`Nonce conflict at ${nonce}`, 'nonce', 'NONCE_CONFLICT', { nonce });
    this.name = 'NonceConflictError';
  }
}
