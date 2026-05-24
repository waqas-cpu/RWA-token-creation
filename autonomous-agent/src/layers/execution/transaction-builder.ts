import {
  createWalletClient,
  createPublicClient,
  http,
  encodeFunctionData,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { arbitrum } from 'viem/chains';
import { config } from '../../config.js';
import type { ActionStep, TransactionRequest, SupportedChain } from '../../types.js';
import { logger } from '../../logger.js';

const CHAIN_CONFIG: Record<SupportedChain, { chainId: number; rpc: string }> = {
  arbitrum: { chainId: 42161, rpc: config.rpc.arbitrum },
  zksync: { chainId: 324, rpc: config.rpc.zksync },
};

const DEX_CONTRACTS: Record<string, Record<SupportedChain, Address>> = {
  uniswap_v3: {
    arbitrum: '0xE592427A0AEce92De3Edee1F18E0157C05861564' as Address,
    zksync: '0x99c56385dB8B202517B7cb08557d657b737a9009' as Address,
  },
  aave_v3: {
    arbitrum: '0x794a61358D6845594F94dc1DB02A252b5b4814aD' as Address,
    zksync: '0x0000000000000000000000000000000000000000' as Address,
  },
};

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

export class TransactionBuilder {
  private account;

  constructor() {
    this.account = privateKeyToAccount(config.agent.privateKey);
  }

  private getPublicClient(chain: SupportedChain) {
    const cfg = CHAIN_CONFIG[chain];
    return createPublicClient({
      chain: arbitrum,
      transport: http(cfg.rpc),
    });
  }

  async buildTransaction(step: ActionStep): Promise<TransactionRequest> {
    logger.info('TxBuilder', `Building ${step.action} transaction on ${step.chain}`);

    const publicClient = this.getPublicClient(step.chain);

    const contractAddress = this.resolveContract(step.protocol, step.chain);
    const calldata = this.encodeAction(step);

    let gasLimit = 300000n;
    let maxFeePerGas = 100000000n;
    let maxPriorityFeePerGas = 1000000n;
    let nonce = 0;

    try {
      [gasLimit, maxFeePerGas, nonce] = await Promise.all([
        publicClient.estimateGas({
          account: this.account.address,
          to: contractAddress,
          data: calldata,
        }),
        publicClient.getGasPrice(),
        publicClient.getTransactionCount({ address: this.account.address }),
      ]);
      maxPriorityFeePerGas = maxFeePerGas / 10n;
    } catch {
      logger.warn('TxBuilder', 'Could not estimate gas, using defaults');
    }

    const tx: TransactionRequest = {
      to: contractAddress,
      data: calldata,
      value: 0n,
      chainId: step.chain === 'zksync' ? 324 : 42161,
      gasLimit: (gasLimit * 120n) / 100n,
      maxFeePerGas,
      maxPriorityFeePerGas,
      nonce,
    };

    logger.info('TxBuilder', 'Transaction built', {
      to: tx.to,
      gasLimit: tx.gasLimit.toString(),
      nonce: tx.nonce,
    });

    return tx;
  }

  buildTransactionMock(step: ActionStep): TransactionRequest {
    logger.info('TxBuilder', `[MOCK] Building ${step.action} transaction on ${step.chain}`);

    const contractAddress = this.resolveContract(step.protocol, step.chain);
    const calldata = this.encodeAction(step);

    return {
      to: contractAddress,
      data: calldata,
      value: 0n,
      chainId: step.chain === 'zksync' ? 324 : 42161,
      gasLimit: 300000n,
      maxFeePerGas: 100000000n,
      maxPriorityFeePerGas: 1000000n,
      nonce: 0,
    };
  }

  private resolveContract(protocol: string, chain: SupportedChain): Address {
    const contracts = DEX_CONTRACTS[protocol];
    if (!contracts) {
      logger.warn('TxBuilder', `Unknown protocol ${protocol}, using zero address`);
      return '0x0000000000000000000000000000000000000000' as Address;
    }
    return contracts[chain];
  }

  private encodeAction(step: ActionStep): Hex {
    if (step.action === 'swap') {
      return encodeFunctionData({
        abi: SWAP_ROUTER_ABI,
        functionName: 'exactInputSingle',
        args: [
          {
            tokenIn: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831' as Address,
            tokenOut: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1' as Address,
            fee: 3000,
            recipient: this.account.address,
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

  getAgentAddress(): Address {
    return this.account.address;
  }
}
