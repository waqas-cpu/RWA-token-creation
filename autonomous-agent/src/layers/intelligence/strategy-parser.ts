import Groq from 'groq-sdk';
import { config } from '../../config.js';
import { ActionSchema, type ActionPlan } from '../../types.js';
import { logger } from '../../logger.js';
import { AgentError } from '../../utils/errors.js';

const STRATEGY_SCHEMA_PROMPT = `You are a DeFi strategy parser. Convert the user's natural language strategy into a structured JSON action plan.

Output a JSON object with these fields:
- strategyName: string — concise name for the strategy
- confidence: number 0-1 — how confident you are in the parsing
- riskLevel: "low" | "medium" | "high" | "critical"
- steps: array of action steps, each with:
  - action: "swap" | "provide_liquidity" | "remove_liquidity" | "borrow" | "repay" | "bridge" | "stake" | "unstake"
  - protocol: string (e.g. "uniswap_v3", "aave_v3", "gmx", "curve")
  - chain: "zksync" | "arbitrum"
  - pair: { tokenIn, tokenOut, amountIn, minAmountOut? }
  - slippageBps: number (basis points, default 50)
  - conditions: optional array of { type, value, asset? }
- reasoning: string — brief explanation of the parsed strategy

Condition types: "price_above", "price_below", "health_factor_below", "tvl_above", "time_after"

Only output valid JSON. No markdown, no code fences.`;

export class StrategyParser {
  private groq: Groq;

  constructor() {
    this.groq = new Groq({ apiKey: config.groq.apiKey });
  }

  async parse(userStrategy: string): Promise<ActionPlan> {
    logger.info('StrategyParser', `Parsing strategy: "${userStrategy}"`);

    try {
      const completion = await this.groq.chat.completions.create({
        model: config.groq.strategyModel,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: STRATEGY_SCHEMA_PROMPT },
          { role: 'user', content: userStrategy },
        ],
        temperature: 0.1,
        max_tokens: 2048,
      });

      const content = completion.choices[0]?.message?.content;
      if (!content) {
        throw new AgentError('Empty response from Groq', 'StrategyParser', 'EMPTY_RESPONSE');
      }

      const parsed = JSON.parse(content) as unknown;
      const plan = ActionSchema.parse(parsed);

      logger.info('StrategyParser', `Parsed strategy: ${plan.strategyName}`, {
        confidence: plan.confidence,
        steps: plan.steps.length,
        riskLevel: plan.riskLevel,
      });

      return plan;
    } catch (error) {
      if (error instanceof AgentError) throw error;
      throw new AgentError(
        `Strategy parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'StrategyParser',
        'PARSE_FAILED',
      );
    }
  }

  parseMock(userStrategy: string): ActionPlan {
    logger.info('StrategyParser', `[MOCK] Parsing strategy: "${userStrategy}"`);

    return ActionSchema.parse({
      strategyName: 'Mock Swap Strategy',
      confidence: 0.92,
      riskLevel: 'medium',
      steps: [
        {
          action: 'swap',
          protocol: 'uniswap_v3',
          chain: 'arbitrum',
          pair: {
            tokenIn: 'USDC',
            tokenOut: 'ETH',
            amountIn: '1000',
            minAmountOut: '0.4',
          },
          slippageBps: 50,
        },
      ],
      reasoning: `Parsed from: "${userStrategy}". Identified swap intent on Uniswap V3 Arbitrum.`,
    });
  }
}
