import { config as dotenvConfig } from 'dotenv';
import { type Address } from 'viem';

dotenvConfig();

function env(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing environment variable: ${key}`);
  }
  return value;
}

export const config = {
  groq: {
    apiKey: env('GROQ_API_KEY', 'demo-key'),
    strategyModel: 'llama-3.3-70b-versatile' as const,
    reasonerModel: 'mixtral-8x7b-32768' as const,
    maxReActSteps: 5,
    confidenceThreshold: 0.85,
  },

  rpc: {
    zksync: env('ZKSYNC_RPC_URL', 'https://mainnet.era.zksync.io'),
    arbitrum: env('ARBITRUM_RPC_URL', 'https://arb1.arbitrum.io/rpc'),
    arbitrumSequencer: env('ARBITRUM_SEQUENCER_URL', 'https://arb1-sequencer.arbitrum.io/rpc'),
  },

  contracts: {
    chainlinkEthUsd: env('CHAINLINK_ETH_USD', '0x639Fe6ab55C921f74e7fac1ee960C0B6293ba612') as Address,
  },

  agent: {
    privateKey: env('AGENT_PRIVATE_KEY', '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80') as `0x${string}`,
  },

  flashbots: {
    relayUrl: env('FLASHBOTS_RELAY_URL', 'https://relay.flashbots.net'),
  },

  safe: {
    address: env('SAFE_ADDRESS', '0x0000000000000000000000000000000000000000') as Address,
  },

  risk: {
    maxSlippageBps: Number(env('MAX_SLIPPAGE_BPS', '50')),
    minTvlUsd: Number(env('MIN_TVL_USD', '10000000')),
    minHealthFactor: Number(env('MIN_HEALTH_FACTOR', '1.5')),
    maxGasWei: BigInt(env('MAX_GAS_WEI', '5000000000000000')),
    mevToleranceEth: Number(env('MEV_TOLERANCE_ETH', '0.1')),
    highValueThresholdUsd: Number(env('HIGH_VALUE_THRESHOLD_USD', '50000')),
  },
} as const;
