import { z } from 'zod';
import type { Hash, Hex, Address } from 'viem';

// ── Strategy & Action Schemas ──

export const AssetPairSchema = z.object({
  tokenIn: z.string(),
  tokenOut: z.string(),
  amountIn: z.string(),
  minAmountOut: z.string().optional(),
});

export const TriggerConditionSchema = z.object({
  type: z.enum(['price_above', 'price_below', 'health_factor_below', 'tvl_above', 'time_after']),
  value: z.string(),
  asset: z.string().optional(),
});

export const ActionStepSchema = z.object({
  action: z.enum(['swap', 'provide_liquidity', 'remove_liquidity', 'borrow', 'repay', 'bridge', 'stake', 'unstake']),
  protocol: z.string(),
  chain: z.enum(['zksync', 'arbitrum']),
  pair: AssetPairSchema,
  slippageBps: z.number().min(0).max(1000).default(50),
  conditions: z.array(TriggerConditionSchema).optional(),
});

export const ActionSchema = z.object({
  strategyName: z.string(),
  confidence: z.number().min(0).max(1),
  riskLevel: z.enum(['low', 'medium', 'high', 'critical']),
  steps: z.array(ActionStepSchema),
  reasoning: z.string(),
});

export type AssetPair = z.infer<typeof AssetPairSchema>;
export type TriggerCondition = z.infer<typeof TriggerConditionSchema>;
export type ActionStep = z.infer<typeof ActionStepSchema>;
export type ActionPlan = z.infer<typeof ActionSchema>;

// ── Risk Types ──

export type RiskViolationType = 'slippage' | 'tvl' | 'health_factor' | 'audit' | 'position_size';

export interface RiskViolation {
  type: RiskViolationType;
  message: string;
  actual: number;
  threshold: number;
}

export interface RiskAssessment {
  passed: boolean;
  violations: RiskViolation[];
  overallRisk: 'low' | 'medium' | 'high' | 'critical';
  healthFactor: number | null;
  timestamp: number;
}

// ── Market Data Types ──

export interface PriceFeed {
  pair: string;
  price: bigint;
  decimals: number;
  updatedAt: number;
  source: 'chainlink' | 'pyth' | 'uniswap_twap';
}

export interface MarketContext {
  prices: Map<string, PriceFeed>;
  gasPrice: bigint;
  blockNumber: bigint;
  timestamp: number;
}

// ── Simulation Types ──

export interface SimulationResult {
  success: boolean;
  gasUsed: bigint;
  returnData: Hex;
  logs: SimulationLog[];
  stateChanges: StateChange[];
  revertReason: string | null;
}

export interface SimulationLog {
  address: Address;
  topics: Hex[];
  data: Hex;
}

export interface StateChange {
  address: Address;
  slot: Hex;
  before: Hex;
  after: Hex;
}

// ── Gas Types ──

export interface GasEstimate {
  l2Gas: bigint;
  l1DataCost: bigint;
  totalWei: bigint;
  totalUsd: number;
  withinBudget: boolean;
}

// ── MEV Types ──

export interface MEVAnalysis {
  sandwichRisk: boolean;
  attackerProfit: bigint;
  recommendation: 'proceed' | 'flashbots' | 'abort';
  details: string;
}

// ── PQ Crypto Types ──

export interface PQKeyPair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
  algorithm: 'ml-dsa-65' | 'ml-kem-768' | 'slh-dsa-shake-256s';
}

export interface PQSignature {
  signature: Uint8Array;
  publicKey: Uint8Array;
  algorithm: string;
  timestamp: number;
}

export interface KEMEncapsulation {
  cipherText: Uint8Array;
  sharedSecret: Uint8Array;
}

// ── Execution Types ──

export interface TransactionRequest {
  to: Address;
  data: Hex;
  value: bigint;
  chainId: number;
  gasLimit: bigint;
  maxFeePerGas: bigint;
  maxPriorityFeePerGas: bigint;
  nonce: number;
}

export interface ExecutionResult {
  hash: Hash;
  status: 'pending' | 'confirmed' | 'failed';
  gasUsed: bigint;
  blockNumber: bigint;
  timestamp: number;
}

// ── Network Types ──

export type SupportedChain = 'zksync' | 'arbitrum';

export interface SequencerHealth {
  ok: boolean;
  latencyMs: number;
  reason: string | null;
}

export interface BridgeTransfer {
  sourceChain: SupportedChain;
  destChain: SupportedChain;
  token: Address;
  amount: bigint;
  messageId: Hash;
  status: 'pending' | 'in_transit' | 'completed' | 'failed';
}

// ── Agent State ──

export interface AgentState {
  isRunning: boolean;
  currentStrategy: ActionPlan | null;
  executionHistory: ExecutionRecord[];
  pqKeys: {
    dilithium: PQKeyPair | null;
    kyber: PQKeyPair | null;
    sphincs: PQKeyPair | null;
  };
}

export interface ExecutionRecord {
  id: string;
  strategy: ActionPlan;
  simulation: SimulationResult;
  gasEstimate: GasEstimate;
  mevAnalysis: MEVAnalysis;
  riskAssessment: RiskAssessment;
  execution: ExecutionResult | null;
  pqSignature: PQSignature;
  timestamp: number;
}
