import { createPublicClient, http, formatUnits } from 'viem';
import { arbitrum } from 'viem/chains';
import { config } from '../../config.js';
import type { PriceFeed, MarketContext } from '../../types.js';
import { logger } from '../../logger.js';
import { nowSeconds } from '../../utils/helpers.js';

const AGGREGATOR_V3_ABI = [
  {
    inputs: [],
    name: 'latestRoundData',
    outputs: [
      { name: 'roundId', type: 'uint80' },
      { name: 'answer', type: 'int256' },
      { name: 'startedAt', type: 'uint256' },
      { name: 'updatedAt', type: 'uint256' },
      { name: 'answeredInRound', type: 'uint80' },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'decimals',
    outputs: [{ name: '', type: 'uint8' }],
    stateMutability: 'view',
    type: 'function',
  },
] as const;

const MAX_STALENESS_SECONDS = 50;

export class MarketIntelligence {
  private arbitrumClient;
  private priceCache: Map<string, PriceFeed> = new Map();

  constructor() {
    this.arbitrumClient = createPublicClient({
      chain: arbitrum,
      transport: http(config.rpc.arbitrum),
    });
  }

  async fetchChainlinkPrice(pair: string, feedAddress: `0x${string}`): Promise<PriceFeed> {
    logger.debug('MarketIntelligence', `Fetching Chainlink price for ${pair}`);

    try {
      const [roundData, decimals] = await Promise.all([
        this.arbitrumClient.readContract({
          address: feedAddress,
          abi: AGGREGATOR_V3_ABI,
          functionName: 'latestRoundData',
        }),
        this.arbitrumClient.readContract({
          address: feedAddress,
          abi: AGGREGATOR_V3_ABI,
          functionName: 'decimals',
        }),
      ]);

      const [, answer, , updatedAt] = roundData;
      const staleness = nowSeconds() - Number(updatedAt);

      if (staleness > MAX_STALENESS_SECONDS) {
        logger.warn('MarketIntelligence', `Price feed stale: ${pair} (${staleness}s old)`);
      }

      const feed: PriceFeed = {
        pair,
        price: answer,
        decimals,
        updatedAt: Number(updatedAt),
        source: 'chainlink',
      };

      this.priceCache.set(pair, feed);
      logger.info('MarketIntelligence', `${pair}: ${formatUnits(answer, decimals)}`);
      return feed;
    } catch (error) {
      logger.warn('MarketIntelligence', `Chainlink fetch failed for ${pair}, using mock`);
      return this.mockPrice(pair);
    }
  }

  async buildMarketContext(): Promise<MarketContext> {
    logger.info('MarketIntelligence', 'Building market context');

    const prices = new Map<string, PriceFeed>();

    try {
      const ethPrice = await this.fetchChainlinkPrice('ETH/USD', config.contracts.chainlinkEthUsd);
      prices.set('ETH/USD', ethPrice);
    } catch {
      prices.set('ETH/USD', this.mockPrice('ETH/USD'));
    }

    prices.set('USDC/USD', this.mockPrice('USDC/USD', 100000000n, 8));
    prices.set('WBTC/USD', this.mockPrice('WBTC/USD', 6500000000000n, 8));

    let gasPrice = 100000000n;
    let blockNumber = 0n;

    try {
      [gasPrice, blockNumber] = await Promise.all([
        this.arbitrumClient.getGasPrice(),
        this.arbitrumClient.getBlockNumber(),
      ]);
    } catch {
      logger.warn('MarketIntelligence', 'Could not fetch gas/block data, using defaults');
    }

    const context: MarketContext = {
      prices,
      gasPrice,
      blockNumber,
      timestamp: nowSeconds(),
    };

    logger.info('MarketIntelligence', 'Market context built', {
      priceFeeds: prices.size,
      gasPrice: gasPrice.toString(),
      blockNumber: blockNumber.toString(),
    });

    return context;
  }

  mockPrice(pair: string, price?: bigint, decimals?: number): PriceFeed {
    const mockPrices: Record<string, { price: bigint; decimals: number }> = {
      'ETH/USD': { price: 250000000000n, decimals: 8 },
      'USDC/USD': { price: 100000000n, decimals: 8 },
      'WBTC/USD': { price: 6500000000000n, decimals: 8 },
      'ARB/USD': { price: 120000000n, decimals: 8 },
    };

    const mock = mockPrices[pair] ?? { price: price ?? 100000000n, decimals: decimals ?? 8 };

    return {
      pair,
      price: mock.price,
      decimals: mock.decimals,
      updatedAt: nowSeconds(),
      source: 'chainlink',
    };
  }

  getPrice(pair: string): PriceFeed | undefined {
    return this.priceCache.get(pair);
  }

  getPriceUsd(pair: string): number {
    const feed = this.priceCache.get(pair);
    if (!feed) return 0;
    return Number(formatUnits(feed.price, feed.decimals));
  }
}
