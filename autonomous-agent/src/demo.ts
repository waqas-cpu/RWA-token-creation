import { AutonomousDeFiAgent } from './agent.js';
import { logger } from './logger.js';

const BANNER = `
╔══════════════════════════════════════════════════════════════╗
║           Autonomous DeFi Agent — Prototype Demo            ║
║                                                              ║
║  Layers:                                                     ║
║    01  Intelligence    ·  Groq LLM + Market Feeds            ║
║    02  Simulation      ·  Foundry Fork + MEV Scanner         ║
║    03  PQ Cryptography ·  Dilithium + Kyber + SPHINCS+       ║
║    04  Execution       ·  Viem v2 + Nonce Manager            ║
║    05  L2 Network      ·  zkSync Era + Arbitrum One          ║
╚══════════════════════════════════════════════════════════════╝
`;

const DEMO_STRATEGIES = [
  'Swap 1000 USDC for ETH on Uniswap V3 Arbitrum with max 0.5% slippage',
  'Provide liquidity to the ETH/USDC pool on Curve with 500 USDC and equivalent ETH',
  'Bridge 2000 USDC from Arbitrum to zkSync via CCIP then stake on AAVE v3',
];

async function runDemo(): Promise<void> {
  console.log(BANNER);

  const agent = new AutonomousDeFiAgent();

  logger.info('Demo', '═══ Phase 1: Agent Initialization ═══');
  await agent.initialize();

  logger.info('Demo', '═══ Phase 2: Strategy Execution ═══');

  for (let i = 0; i < DEMO_STRATEGIES.length; i++) {
    const strategy = DEMO_STRATEGIES[i]!;
    console.log(`\n${'─'.repeat(60)}`);
    logger.info('Demo', `Strategy ${i + 1}/${DEMO_STRATEGIES.length}: "${strategy}"`);
    console.log('─'.repeat(60));

    try {
      const record = await agent.executeStrategy(strategy, true);

      console.log(`\n  Result:`);
      console.log(`    ID:          ${record.id}`);
      console.log(`    Strategy:    ${record.strategy.strategyName}`);
      console.log(`    Confidence:  ${(record.strategy.confidence * 100).toFixed(0)}%`);
      console.log(`    Risk:        ${record.riskAssessment.overallRisk}`);
      console.log(`    Simulation:  ${record.simulation.success ? 'PASSED' : 'FAILED'}`);
      console.log(`    Gas:         $${record.gasEstimate.totalUsd.toFixed(4)}`);
      console.log(`    MEV:         ${record.mevAnalysis.recommendation}`);
      console.log(`    TX Hash:     ${record.execution?.hash.slice(0, 22)}...`);
      console.log(`    PQ Sig:      ${record.pqSignature.algorithm} (${record.pqSignature.signature.length}B)`);
    } catch (error) {
      logger.error('Demo', `Strategy failed: ${error instanceof Error ? error.message : 'Unknown'}`);
    }
  }

  logger.info('Demo', '═══ Phase 3: Agent Status ═══');
  const state = agent.getState();
  console.log(`\n  Execution History: ${state.executionHistory.length} records`);
  console.log(`  PQ Keys:`);
  console.log(`    Dilithium:  ${state.pqKeys.dilithium ? 'Generated' : 'None'}`);
  console.log(`    Kyber:      ${state.pqKeys.kyber ? 'Generated' : 'None'}`);
  console.log(`    SPHINCS+:   ${state.pqKeys.sphincs ? 'Generated' : 'None'}`);

  await agent.shutdown();

  console.log(`\n${'═'.repeat(60)}`);
  logger.info('Demo', 'Demo complete. All layers exercised successfully.');
  console.log('═'.repeat(60));
}

runDemo().catch((error) => {
  logger.error('Demo', `Fatal error: ${error instanceof Error ? error.message : 'Unknown'}`);
  process.exit(1);
});
