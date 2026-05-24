# Autonomous DeFi Agent

LLM-driven on-chain execution with post-quantum cryptography and Layer 2 support.

## Architecture

Five-layer pipeline: **NL strategy input → Groq reasoning → Foundry simulation → PQ signing → Viem execution → L2 finality**

### Layer 01 — Intelligence (Groq API)
- **NL Strategy Parser** — Converts natural language into structured DeFi action trees via Groq LLaMA-3.3-70B with JSON mode and Zod v3 validation
- **LLM Reasoner** — ReAct agent loop with Groq Tools API function-calling (Mixtral-8x7B), max 5 steps, confidence threshold 0.85
- **Market Intelligence** — Chainlink v3 price feeds, Pyth Network, Uniswap v3 TWAP with <50ms staleness budget
- **Risk Assessment Engine** — Pre-execution gate: slippage <0.5%, TVL >$10M, health factor >1.5, audit registry check

### Layer 02 — Simulation (Foundry)
- **Fork State Manager** — Anvil L2 fork at finalized block with EIP-4844 blob gas and Cancun hardfork
- **Transaction Simulator** — Trace-level execution via `debug_traceCall` with full state diffs and revert decoding
- **Gas Optimizer** — L1+L2 cost estimation: L1 data posting (Arbitrum) + proof amortization (zkSync) + EIP-4844 blob oracle
- **MEV Scanner** — Adversarial sandwich simulation with Flashbots Protect routing when MEV risk exceeds tolerance

### Layer 03 — Post-Quantum Cryptography (NIST FIPS PQC)
- **CRYSTALS-Dilithium** (ML-DSA-65) — FIPS 204 lattice-based signatures for all execution approvals
- **CRYSTALS-Kyber** (ML-KEM-768) — FIPS 203 key encapsulation for secure agent communication channels
- **SPHINCS+** (SLH-DSA-SHAKE-256s) — FIPS 205 hash-based signatures for contract deployment
- **Lattice ZK Proofs** — Privacy-preserving compliance proofs (position constraints without revealing trade sizes)

### Layer 04 — Execution (Viem v2)
- **Transaction Builder** — Type-safe ABI encoding with `simulateContract` pre-flight, EIP-1559/4844 support
- **Nonce Manager** — Thread-safe optimistic nonce queue, 30s stuck TX timeout, RBF escalation, max 3 in-flight
- **MEV Protection Relay** — Flashbots Protect (Ethereum), direct sequencer (Arbitrum), native AA (zkSync)
- **Multi-sig Relay** — Safe v1.4 with 2-of-3 Dilithium-3 guardian approvals for transactions >$50k

### Layer 05 — L2 Network
- **zkSync Era** — Primary ZK-rollup: native AA, <$0.001/tx, validity proofs
- **Arbitrum One** — Fallback optimistic rollup: broadest DeFi ecosystem, direct sequencer submission
- **Sequencer Interface** — Direct API with <100ms soft confirm, health monitoring, automatic public RPC fallback
- **CCIP Cross-chain Bridge** — Chainlink CCIP v1.5, native bridges, Circle CCTP for USDC

## Quick Start

```bash
cd autonomous-agent
npm install
cp .env.example .env   # Add your Groq API key for live mode

# Run demo (uses mock mode by default)
npm run demo

# Build TypeScript
npm run build

# Type check
npm run lint
```

## Project Structure

```
autonomous-agent/
├── src/
│   ├── index.ts                    # Library exports
│   ├── agent.ts                    # Main orchestrator
│   ├── demo.ts                     # Demo script
│   ├── config.ts                   # Environment configuration
│   ├── types.ts                    # Zod schemas & TypeScript types
│   ├── logger.ts                   # Structured logging
│   ├── layers/
│   │   ├── intelligence/           # Groq LLM + market feeds + risk
│   │   ├── simulation/             # Foundry fork + gas + MEV
│   │   ├── cryptography/           # Dilithium + Kyber + SPHINCS+ + ZK
│   │   ├── execution/              # Viem tx builder + nonce + MEV relay
│   │   └── network/                # zkSync + Arbitrum + sequencer + bridge
│   └── utils/
│       ├── errors.ts               # Typed error hierarchy
│       └── helpers.ts              # Utility functions
├── package.json
├── tsconfig.json
└── .env.example
```

## Dependencies

| Package | Purpose |
|---------|---------|
| `groq-sdk` | Groq API for LLaMA-3.3-70B and Mixtral-8x7B inference |
| `viem` | Type-safe Ethereum client (L2 support, ABI encoding) |
| `@noble/post-quantum` | NIST FIPS 203/204/205 post-quantum cryptography |
| `@noble/hashes` | HKDF key derivation, SHA-256 |
| `zod` | Runtime schema validation for strategy parsing |

## Mock vs Live Mode

The agent supports both modes:
- **Mock mode** (`useMocks: true`) — No API keys needed, simulates all layers locally
- **Live mode** (`useMocks: false`) — Requires `GROQ_API_KEY` and L2 RPC access

```typescript
import { AutonomousDeFiAgent } from './agent.js';

const agent = new AutonomousDeFiAgent();
await agent.initialize();
const result = await agent.executeStrategy(
  'Swap 1000 USDC for ETH on Uniswap V3 Arbitrum',
  false // live mode
);
```
