import type { RedemptionFeeTier } from './redemptionFee'
import BigNumber from 'bignumber.js'
import { differenceInDays, parseISO } from 'date-fns'
import { matchRateForHoldingDays } from './redemptionFee'

/**
 * 赎回费估算（前后端/表单共享的纯函数）：
 * 基于可见的近期交易按 FIFO 重建买入批次，估算卖出/转换时各费率档的份额与费用。
 *
 * 注意: recentTransactions 仅包含最近 7 笔已确认交易，结果仅为「估算」，
 * 实际费用以确认时后端计算为准。
 */

export interface RecentTxLike {
  type?: string
  date?: string | null
  shares?: number | string | null
}

export interface RedemptionFeeEstimateInput {
  /** 卖出/转换日期 (yyyy-MM-dd) */
  sellDate?: string | null
  /** 本次卖出/转出的份额；为 0 或空时仍会计算 safeSharesAvailable */
  sharesToSell?: number | null
  /** 最近已确认交易（用于重建 FIFO 批次） */
  recentTransactions?: ReadonlyArray<RecentTxLike> | null
  /** 基金费率信息；无阶梯时回退到 <7 天 1.5% 的硬编码规则 */
  fees?: { redemptionFees?: RedemptionFeeTier[] | null } | null
  /** 当前持有份额，用于估算净值(市值/份额) */
  currentShares?: number | null
  /** 当前预估市值，用于估算净值(市值/份额) */
  currentMarketValue?: number | null
}

export interface RedemptionFeeTierBreakdown {
  /** 费率数值(如 1.5 表示 1.5%) */
  rate: number
  /** 该费率档的份额 */
  shares: number
  /** 该费率档的预估费用 */
  fee: number
}

export interface RedemptionFeeEstimate {
  /** 各费率档明细（按费率降序） */
  tiers: RedemptionFeeTierBreakdown[]
  /** 预估赎回费合计 */
  totalFee: number
  /** 需收费的份额合计 */
  totalFeeShares: number
  /** 本次卖出消耗的免赎回费份额（TradeForm "免赎回费"快捷按钮） */
  safeShares: number
  /** 所有可见买入批次中可免赎回费的份额合计（ConvertForm 可用安全份额） */
  safeSharesAvailable: number
}

/** 返回全零的估算结果 */
function emptyEstimate(): RedemptionFeeEstimate {
  return {
    tiers: [],
    totalFee: 0,
    totalFeeShares: 0,
    safeShares: 0,
    safeSharesAvailable: 0,
  }
}

export function estimateRedemptionFee(input: RedemptionFeeEstimateInput): RedemptionFeeEstimate {
  const { sellDate, recentTransactions, fees, currentShares, currentMarketValue } = input
  if (!sellDate)
    return emptyEstimate()

  const sellParsed = parseISO(sellDate)
  if (Number.isNaN(sellParsed.getTime()))
    return emptyEstimate()

  // 重建 FIFO 买入批次队列（仅基于可见的近期交易，按时间正序）
  const buyLots = (recentTransactions ?? [])
    .filter(t => (t.type === 'buy' || t.type === 'convert_in') && Number(t.shares) > 0 && !!t.date)
    .map(t => ({
      date: t.date as string,
      shares: Number(t.shares),
    }))
    .sort((a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime())

  if (buyLots.length === 0)
    return emptyEstimate()

  const tiers = fees?.redemptionFees ?? null
  // 估算净值：用市值/份额，无则按 1.0
  const estimatedNav = currentMarketValue && currentShares
    ? currentMarketValue / currentShares
    : 1.0

  let sharesToSell = new BigNumber(input.sharesToSell ?? 0)
  if (sharesToSell.isNaN() || sharesToSell.isNegative())
    sharesToSell = new BigNumber(0)

  const tierMap = new Map<number, { shares: BigNumber, fee: BigNumber }>()
  let safeConsumed = new BigNumber(0)
  let safeAvailable = new BigNumber(0)

  for (const lot of buyLots) {
    const diffDays = differenceInDays(sellParsed, parseISO(lot.date))
    let rate = 0
    if (tiers && tiers.length > 0) {
      // 有阶梯：按持有天数匹配档位；未匹配按免赎回费处理
      rate = matchRateForHoldingDays(tiers, diffDays) ?? 0
    }
    else {
      // 无阶梯数据：回退硬编码（<7 天视为 1.5%）
      rate = diffDays < 7
        ? 1.5
        : 0
    }

    if (rate <= 0)
      safeAvailable = safeAvailable.plus(lot.shares)

    if (sharesToSell.lte(0))
      continue

    const take = BigNumber.min(lot.shares, sharesToSell)
    if (rate > 0) {
      const item = tierMap.get(rate) || {
        shares: new BigNumber(0),
        fee: new BigNumber(0),
      }
      item.shares = item.shares.plus(take)
      item.fee = item.fee.plus(take.multipliedBy(estimatedNav).multipliedBy(rate / 100))
      tierMap.set(rate, item)
    }
    else {
      safeConsumed = safeConsumed.plus(take)
    }
    sharesToSell = sharesToSell.minus(take)
  }

  const tierBreakdown: RedemptionFeeTierBreakdown[] = [
    ...tierMap.entries(),
  ]
    .map(([rate, v]) => ({
      rate,
      shares: v.shares.toNumber(),
      fee: v.fee.toNumber(),
    }))
    .sort((a, b) => b.rate - a.rate)

  return {
    tiers: tierBreakdown,
    totalFee: tierBreakdown.reduce((sum, t) => sum + t.fee, 0),
    totalFeeShares: tierBreakdown.reduce((sum, t) => sum + t.shares, 0),
    safeShares: safeConsumed.toNumber(),
    safeSharesAvailable: safeAvailable.toNumber(),
  }
}
