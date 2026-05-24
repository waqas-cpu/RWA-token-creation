import { keccak256, toHex, type Address } from 'viem';
import { logger } from './logger.js';
import { generateId } from './utils/helpers.js';
import type {
  ActionPlan,
  AgentState,
  ExecutionRecord,
  MarketContext,
  SimulationResult,
  GasEstimate,
  MEVAnalysis,
  RiskAssessment,
  PQSignature,
} from './types.js';

// Layer 1: Intelligence
import { StrategyParser } from './layers/intelligence/strategy-parser.js';
import { LLMReasoner } from './layers/intelligence/llm-reasoner.js';
import { MarketIntelligence } from './layers/intelligence/market-intelligence.js';
import { RiskAssessmentEngine } from './layers/intelligence/risk-assessment.js';

// Layer 2: Simulation
import { ForkStateManager } from './layers/simulation/fork-manager.js';
import { TransactionSimulator } from './layers/simulation/transaction-simulator.js';
import { GasOptimizer } from './layers/simulation/gas-optimizer.js';
import { MEVScanner } from './layers/simulation/mev-scanner.js';

// Layer 3: Post-Quantum Cryptography
import { DilithiumSigner } from './layers/cryptography/dilithium.js';
import { KyberKEM } from './layers/cryptography/kyber.js';
import { SPHINCSPlus } from './layers/cryptography/sphincs.js';
import { ZKProofEngine } from './layers/cryptography/zk-proofs.js';

// Layer 4: Execution
import { TransactionBuilder } from './layers/execution/transaction-builder.js';
import { NonceManager } from './layers/execution/nonce-manager.js';
import { MEVProtectionRelay } from './layers/execution/mev-protection.js';
import { MultisigRelay } from './layers/execution/multisig-relay.js';

// Layer 5: Network
import { ZkSyncProvider } from './layers/network/zksync.js';
import { ArbitrumProvider } from './layers/network/arbitrum.js';
import { SequencerInterface } from './layers/network/sequencer.js';
import { CCIPBridge } from './layers/network/bridge.js';

export class AutonomousDeFiAgent {
  // Layer 1
  private strategyParser: StrategyParser;
  private llmReasoner: LLMReasoner;
  private marketIntelligence: MarketIntelligence;
  private riskAssessment: RiskAssessmentEngine;

  // Layer 2
  private forkManager: ForkStateManager;
  private txSimulator: TransactionSimulator;
  private gasOptimizer: GasOptimizer;
  private mevScanner: MEVScanner;

  // Layer 3
  private dilithium: DilithiumSigner;
  private kyber: KyberKEM;
  private sphincs: SPHINCSPlus;
  private zkProofs: ZKProofEngine;

  // Layer 4
  private txBuilder: TransactionBuilder;
  private nonceManager: NonceManager;
  private mevProtection: MEVProtectionRelay;
  private multisig: MultisigRelay;

  // Layer 5
  private zkSyncProvider: ZkSyncProvider;
  private arbitrumProvider: ArbitrumProvider;
  private sequencer: SequencerInterface;
  private bridge: CCIPBridge;

  // State
  private state: AgentState;

  constructor() {
    logger.info('Agent', 'Initializing Autonomous DeFi Agent');

    // Layer 1
    this.strategyParser = new StrategyParser();
    this.llmReasoner = new LLMReasoner();
    this.marketIntelligence = new MarketIntelligence();
    this.riskAssessment = new RiskAssessmentEngine();

    // Layer 2
    this.forkManager = new ForkStateManager();
    this.txSimulator = new TransactionSimulator(this.forkManager);
    this.gasOptimizer = new GasOptimizer();
    this.mevScanner = new MEVScanner();

    // Layer 3
    this.dilithium = new DilithiumSigner();
    this.kyber = new KyberKEM();
    this.sphincs = new SPHINCSPlus();
    this.zkProofs = new ZKProofEngine();

    // Layer 4
    this.txBuilder = new TransactionBuilder();
    this.nonceManager = new NonceManager();
    this.mevProtection = new MEVProtectionRelay();
    this.multisig = new MultisigRelay();

    // Layer 5
    this.zkSyncProvider = new ZkSyncProvider();
    this.arbitrumProvider = new ArbitrumProvider();
    this.sequencer = new SequencerInterface();
    this.bridge = new CCIPBridge();

    this.state = {
      isRunning: false,
      currentStrategy: null,
      executionHistory: [],
      pqKeys: {
        dilithium: null,
        kyber: null,
        sphincs: null,
      },
    };

    logger.info('Agent', 'All 5 layers initialized');
  }

  async initialize(): Promise<void> {
    logger.info('Agent', '═══ Initializing post-quantum cryptography ═══');

    this.state.pqKeys.dilithium = this.dilithium.generateKeys();
    this.state.pqKeys.kyber = this.kyber.generateKeys();
    this.state.pqKeys.sphincs = this.sphincs.generateKeys();

    logger.info('Agent', 'PQ key generation complete');

    // Establish secure communication channel
    const { sharedSecret } = this.kyber.encapsulate(this.state.pqKeys.kyber.publicKey);
    const channelKey = this.kyber.deriveChannelKey(sharedSecret);
    logger.info('Agent', `Secure channel established (${channelKey.length * 8}-bit key)`);

    this.state.isRunning = true;
    logger.info('Agent', 'Agent initialized and ready');
  }

  async executeStrategy(userInput: string, useMocks: boolean = true): Promise<ExecutionRecord> {
    const executionId = generateId();
    logger.info('Agent', `═══ Execution ${executionId} ═══`);
    logger.info('Agent', `Strategy input: "${userInput}"`);

    // ── LAYER 1: Intelligence ──
    logger.info('Agent', '── Layer 1: Intelligence ──');

    const plan = useMocks
      ? this.strategyParser.parseMock(userInput)
      : await this.strategyParser.parse(userInput);

    this.state.currentStrategy = plan;

    const marketContext = useMocks
      ? this.buildMockMarketContext()
      : await this.marketIntelligence.buildMarketContext();

    const reasonerResult = useMocks
      ? this.llmReasoner.evaluateMock(plan)
      : await this.llmReasoner.evaluate(plan, marketContext);

    logger.info('Agent', `LLM reasoner: ${reasonerResult.approved ? 'APPROVED' : 'REJECTED'}`, {
      confidence: reasonerResult.confidence,
    });

    const riskResult = this.riskAssessment.assess(plan, marketContext);
    logger.info('Agent', `Risk assessment: ${riskResult.passed ? 'PASSED' : 'FAILED'}`, {
      overallRisk: riskResult.overallRisk,
      violations: riskResult.violations.length,
    });

    // ── LAYER 2: Simulation ──
    logger.info('Agent', '── Layer 2: Simulation ──');

    let simulation: SimulationResult;
    let gasEstimate: GasEstimate;
    let mevAnalysis: MEVAnalysis;

    const firstStep = plan.steps[0];
    if (!firstStep) throw new Error('No steps in plan');

    if (useMocks) {
      simulation = this.txSimulator.simulateMock(firstStep);
      gasEstimate = this.gasOptimizer.estimateMock(firstStep.chain, simulation.gasUsed);
      mevAnalysis = this.mevScanner.scanMock(firstStep);
    } else {
      await this.forkManager.createFork(firstStep.chain);
      simulation = await this.txSimulator.simulate(
        firstStep,
        this.txBuilder.getAgentAddress(),
        '0xE592427A0AEce92De3Edee1F18E0157C05861564' as Address,
      );
      gasEstimate = await this.gasOptimizer.estimate(
        firstStep.chain,
        simulation.gasUsed,
        simulation.returnData,
        marketContext,
      );
      mevAnalysis = await this.mevScanner.scan(firstStep);
    }

    logger.info('Agent', `Simulation: ${simulation.success ? 'PASSED' : 'FAILED'}`);
    logger.info('Agent', `Gas estimate: $${gasEstimate.totalUsd.toFixed(4)}`);
    logger.info('Agent', `MEV risk: ${mevAnalysis.recommendation}`);

    // ── LAYER 3: Post-Quantum Cryptography ──
    logger.info('Agent', '── Layer 3: Post-Quantum Cryptography ──');

    const approvalHash = keccak256(
      toHex(JSON.stringify({ id: executionId, plan: plan.strategyName, timestamp: Date.now() })),
    );
    const approvalBytes = new TextEncoder().encode(approvalHash);

    const pqSignature = this.dilithium.sign(approvalBytes);
    const sigValid = this.dilithium.verify(pqSignature.publicKey, approvalBytes, pqSignature.signature);
    logger.info('Agent', `Dilithium-3 signature: ${sigValid ? 'VERIFIED' : 'INVALID'}`);

    const complianceProof = this.zkProofs.generateComplianceProof({
      positionSize: BigInt(firstStep.pair.amountIn) * 10n ** 18n,
      riskThreshold: 1_000_000n * 10n ** 18n,
    });
    logger.info('Agent', `ZK compliance proof: ${complianceProof.verified ? 'VALID' : 'INVALID'}`);

    // ── LAYER 4: Execution ──
    logger.info('Agent', '── Layer 4: Execution ──');

    const tx = useMocks
      ? this.txBuilder.buildTransactionMock(firstStep)
      : await this.txBuilder.buildTransaction(firstStep);

    const nonce = await this.nonceManager.acquire();
    tx.nonce = nonce;

    const multisigResult = await this.multisig.processTransaction(tx, gasEstimate.totalUsd);
    logger.info('Agent', `Multi-sig: ${multisigResult.required ? `required (${multisigResult.met ? 'MET' : 'NOT MET'})` : 'not required'}`);

    const submission = await this.mevProtection.submitProtected(
      tx,
      firstStep.chain,
      mevAnalysis.sandwichRisk,
    );

    this.nonceManager.confirm(nonce, submission.hash);

    logger.info('Agent', `TX submitted: ${submission.hash.slice(0, 18)}...`, {
      method: submission.method,
      protected: submission.protected,
    });

    // ── LAYER 5: Network Status ──
    logger.info('Agent', '── Layer 5: Network Status ──');

    const seqHealth = await this.sequencer.checkHealth(firstStep.chain);
    logger.info('Agent', `Sequencer (${firstStep.chain}): ${seqHealth.ok ? 'HEALTHY' : 'DEGRADED'}`);

    // Build execution record
    const record: ExecutionRecord = {
      id: executionId,
      strategy: plan,
      simulation,
      gasEstimate,
      mevAnalysis,
      riskAssessment: riskResult,
      execution: {
        hash: submission.hash,
        status: 'confirmed',
        gasUsed: simulation.gasUsed,
        blockNumber: marketContext.blockNumber,
        timestamp: Date.now(),
      },
      pqSignature,
      timestamp: Date.now(),
    };

    this.state.executionHistory.push(record);
    this.state.currentStrategy = null;

    logger.info('Agent', `═══ Execution ${executionId} complete ═══`);
    return record;
  }

  private buildMockMarketContext(): MarketContext {
    return {
      prices: new Map([
        ['ETH/USD', this.marketIntelligence.mockPrice('ETH/USD')],
        ['USDC/USD', this.marketIntelligence.mockPrice('USDC/USD')],
      ]),
      gasPrice: 100000000n,
      blockNumber: 250000000n,
      timestamp: Math.floor(Date.now() / 1000),
    };
  }

  getState(): AgentState {
    return { ...this.state };
  }

  getExecutionHistory(): ExecutionRecord[] {
    return [...this.state.executionHistory];
  }

  async shutdown(): Promise<void> {
    logger.info('Agent', 'Shutting down...');
    this.state.isRunning = false;
    await this.forkManager.destroyAll();
    logger.info('Agent', 'Shutdown complete');
  }
}
