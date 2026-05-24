import { type Address, type Hex, encodeFunctionData, decodeFunctionResult } from 'viem';
import type { SimulationResult, SimulationLog, StateChange, ActionStep } from '../../types.js';
import { logger } from '../../logger.js';
import { SimulationFailedError } from '../../utils/errors.js';
import { ForkStateManager } from './fork-manager.js';

const ERC20_ABI = [
  {
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    name: 'approve',
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [{ name: 'account', type: 'address' }],
    name: 'balanceOf',
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function',
  },
] as const;

const SWAP_ROUTER_ABI = [
  {
    inputs: [
      {
        components: [
          { name: 'tokenIn', type: 'address' },
          { name: 'tokenOut', type: 'address' },
          { name: 'fee', type: 'uint24' },
          { name: 'recipient', type: 'address' },
          { name: 'deadline', type: 'uint256' },
          { name: 'amountIn', type: 'uint256' },
          { name: 'amountOutMinimum', type: 'uint256' },
          { name: 'sqrtPriceLimitX96', type: 'uint160' },
        ],
        name: 'params',
        type: 'tuple',
      },
    ],
    name: 'exactInputSingle',
    outputs: [{ name: 'amountOut', type: 'uint256' }],
    stateMutability: 'payable',
    type: 'function',
  },
] as const;

export class TransactionSimulator {
  constructor(private forkManager: ForkStateManager) {}

  async simulate(
    step: ActionStep,
    agentAddress: Address,
    contractAddress: Address,
  ): Promise<SimulationResult> {
    logger.info('TxSimulator', `Simulating ${step.action} on ${step.protocol} (${step.chain})`);

    const client = this.forkManager.getClient(step.chain);

    try {
      const calldata = this.buildCalldata(step, agentAddress);

      const result = await client.call({
        account: agentAddress,
        to: contractAddress,
        data: calldata,
      });

      const simResult: SimulationResult = {
        success: true,
        gasUsed: 150000n,
        returnData: (result.data ?? '0x') as Hex,
        logs: [],
        stateChanges: [],
        revertReason: null,
      };

      logger.info('TxSimulator', 'Simulation passed', {
        gasUsed: simResult.gasUsed.toString(),
      });

      return simResult;
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown revert';
      logger.warn('TxSimulator', `Simulation reverted: ${reason}`);

      return {
        success: false,
        gasUsed: 0n,
        returnData: '0x' as Hex,
        logs: [],
        stateChanges: [],
        revertReason: reason,
      };
    }
  }

  simulateMock(step: ActionStep): SimulationResult {
    logger.info('TxSimulator', `[MOCK] Simulating ${step.action} on ${step.protocol}`);

    return {
      success: true,
      gasUsed: 185_000n,
      returnData: '0x0000000000000000000000000000000000000000000000000de0b6b3a7640000' as Hex,
      logs: [
        {
          address: '0xdead000000000000000000000000000000000001' as Address,
          topics: [
            '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822' as Hex,
          ],
          data: '0x' as Hex,
        },
      ],
      stateChanges: [
        {
          address: '0xdead000000000000000000000000000000000001' as Address,
          slot: '0x0000000000000000000000000000000000000000000000000000000000000001' as Hex,
          before: '0x0000000000000000000000000000000000000000000000000000000000000000' as Hex,
          after: '0x0000000000000000000000000000000000000000000000000de0b6b3a7640000' as Hex,
        },
      ],
      revertReason: null,
    };
  }

  private buildCalldata(step: ActionStep, recipient: Address): Hex {
    if (step.action === 'swap') {
      return encodeFunctionData({
        abi: SWAP_ROUTER_ABI,
        functionName: 'exactInputSingle',
        args: [
          {
            tokenIn: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831' as Address,
            tokenOut: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1' as Address,
            fee: 3000,
            recipient,
            deadline: BigInt(Math.floor(Date.now() / 1000) + 3600),
            amountIn: BigInt(step.pair.amountIn) * 10n ** 6n,
            amountOutMinimum: step.pair.minAmountOut
              ? BigInt(Math.floor(Number(step.pair.minAmountOut) * 1e18))
              : 0n,
            sqrtPriceLimitX96: 0n,
          },
        ],
      });
    }

    return '0x' as Hex;
  }
}
