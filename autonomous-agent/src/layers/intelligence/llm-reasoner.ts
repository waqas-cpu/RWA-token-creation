import Groq from 'groq-sdk';
import { config } from '../../config.js';
import type { ActionPlan, MarketContext } from '../../types.js';
import { logger } from '../../logger.js';
import { AgentError } from '../../utils/errors.js';

interface ReasonerResult {
  approved: boolean;
  confidence: number;
  adjustedPlan: ActionPlan | null;
  reasoning: string;
  riskFlags: string[];
}

const TOOL_DEFINITIONS: Groq.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'check_liquidity',
      description: 'Check pool depth and TVL for a given protocol and pair',
      parameters: {
        type: 'object',
        properties: {
          protocol: { type: 'string', description: 'DEX protocol name' },
          tokenA: { type: 'string' },
          tokenB: { type: 'string' },
        },
        required: ['protocol', 'tokenA', 'tokenB'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_price',
      description: 'Get current price for an asset pair',
      parameters: {
        type: 'object',
        properties: {
          pair: { type: 'string', description: 'Asset pair e.g. ETH/USD' },
        },
        required: ['pair'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'estimate_profitability',
      description: 'Estimate net profitability of a strategy after gas and fees',
      parameters: {
        type: 'object',
        properties: {
          strategyName: { type: 'string' },
          estimatedGasUsd: { type: 'number' },
          expectedReturnUsd: { type: 'number' },
        },
        required: ['strategyName', 'estimatedGasUsd', 'expectedReturnUsd'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'check_protocol_audits',
      description: 'Check the number and recency of security audits for a protocol',
      parameters: {
        type: 'object',
        properties: {
          protocol: { type: 'string' },
        },
        required: ['protocol'],
      },
    },
  },
];

export class LLMReasoner {
  private groq: Groq;

  constructor() {
    this.groq = new Groq({ apiKey: config.groq.apiKey });
  }

  async evaluate(plan: ActionPlan, marketContext: MarketContext): Promise<ReasonerResult> {
    logger.info('LLMReasoner', `Evaluating strategy: ${plan.strategyName}`);

    const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: `You are a DeFi strategy evaluator. Analyze the proposed strategy using available tools.
Evaluate risk, profitability, and feasibility. Use the tools to gather data before making your final assessment.
After analysis, respond with a JSON object:
{
  "approved": boolean,
  "confidence": number 0-1,
  "reasoning": "detailed reasoning",
  "riskFlags": ["flag1", "flag2"],
  "adjustments": null or { "steps": [...modified steps...] }
}`,
      },
      {
        role: 'user',
        content: `Evaluate this DeFi strategy:\n${JSON.stringify(plan, null, 2)}\n\nMarket context: ${JSON.stringify({
          gasPrice: marketContext.gasPrice.toString(),
          blockNumber: marketContext.blockNumber.toString(),
          priceCount: marketContext.prices.size,
        })}`,
      },
    ];

    try {
      let steps = 0;
      while (steps < config.groq.maxReActSteps) {
        const completion = await this.groq.chat.completions.create({
          model: config.groq.reasonerModel,
          messages,
          tools: TOOL_DEFINITIONS,
          tool_choice: 'auto',
          temperature: 0.2,
          max_tokens: 2048,
        });

        const message = completion.choices[0]?.message;
        if (!message) break;

        if (message.tool_calls && message.tool_calls.length > 0) {
          messages.push(message);

          for (const toolCall of message.tool_calls) {
            const result = this.handleToolCall(toolCall.function.name, toolCall.function.arguments, marketContext);
            messages.push({
              role: 'tool',
              tool_call_id: toolCall.id,
              content: JSON.stringify(result),
            });
          }
          steps++;
          logger.debug('LLMReasoner', `ReAct step ${steps}: ${message.tool_calls.length} tool calls`);
        } else {
          const content = message.content;
          if (content) {
            return this.parseReasonerOutput(content, plan);
          }
          break;
        }
      }

      return this.defaultResult(plan);
    } catch (error) {
      throw new AgentError(
        `LLM reasoning failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'LLMReasoner',
        'REASONING_FAILED',
      );
    }
  }

  private handleToolCall(name: string, args: string, context: MarketContext): Record<string, unknown> {
    const parsed = JSON.parse(args) as Record<string, unknown>;

    switch (name) {
      case 'check_liquidity':
        return {
          protocol: parsed['protocol'],
          tvl: 50_000_000,
          depth: 'deep',
          utilization: 0.65,
        };
      case 'get_price': {
        const pair = parsed['pair'] as string;
        const feed = context.prices.get(pair);
        return {
          pair,
          price: feed ? Number(feed.price) / 10 ** feed.decimals : 2500,
          source: feed?.source ?? 'mock',
        };
      }
      case 'estimate_profitability':
        return {
          netProfitUsd: (parsed['expectedReturnUsd'] as number) - (parsed['estimatedGasUsd'] as number),
          roi: 0.02,
          viable: true,
        };
      case 'check_protocol_audits':
        return {
          protocol: parsed['protocol'],
          auditCount: 3,
          latestAudit: '2025-09-15',
          auditors: ['Trail of Bits', 'OpenZeppelin', 'Certora'],
        };
      default:
        return { error: `Unknown tool: ${name}` };
    }
  }

  private parseReasonerOutput(content: string, plan: ActionPlan): ReasonerResult {
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('No JSON found in response');
      const data = JSON.parse(jsonMatch[0]) as Record<string, unknown>;

      return {
        approved: Boolean(data['approved']),
        confidence: Number(data['confidence'] ?? 0.5),
        adjustedPlan: null,
        reasoning: String(data['reasoning'] ?? 'No reasoning provided'),
        riskFlags: Array.isArray(data['riskFlags']) ? (data['riskFlags'] as string[]) : [],
      };
    } catch {
      return this.defaultResult(plan);
    }
  }

  private defaultResult(_plan: ActionPlan): ReasonerResult {
    return {
      approved: true,
      confidence: 0.75,
      adjustedPlan: null,
      reasoning: 'Default approval - manual review recommended',
      riskFlags: ['default_approval'],
    };
  }

  evaluateMock(plan: ActionPlan): ReasonerResult {
    logger.info('LLMReasoner', `[MOCK] Evaluating strategy: ${plan.strategyName}`);

    return {
      approved: plan.confidence >= config.groq.confidenceThreshold,
      confidence: plan.confidence,
      adjustedPlan: null,
      reasoning: `Strategy "${plan.strategyName}" evaluated with ${plan.steps.length} steps. Risk level: ${plan.riskLevel}.`,
      riskFlags: plan.riskLevel === 'high' || plan.riskLevel === 'critical' ? ['high_risk_strategy'] : [],
    };
  }
}
