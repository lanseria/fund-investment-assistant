import { describe, expect, it } from 'vitest'
import { estimateRedemptionFee } from '../shared/redemptionFeeEstimate'

describe('estimateRedemptionFee', () => {
  it('无费率阶梯时回退 <7 天 1.5%，其余为安全份额', () => {
    const res = estimateRedemptionFee({
      sellDate: '2026-01-20',
      sharesToSell: 200,
      recentTransactions: [
        { type: 'buy', date: '2026-01-18', shares: 150 }, // 2 天：1.5%
        { type: 'buy', date: '2026-01-01', shares: 100 }, // 19 天：安全
      ],
      currentShares: 250,
      currentMarketValue: 2500, // 净值 10
    })
    // FIFO：先消耗 100 份安全旧份额，再从 1.5% 档取 100 份
    expect(res.tiers).toHaveLength(1)
    expect(res.tiers[0]!.rate).toBe(1.5)
    expect(res.tiers[0]!.shares).toBe(100)
    expect(res.tiers[0]!.fee).toBeCloseTo(100 * 10 * 0.015, 6)
    expect(res.safeShares).toBe(100)
    expect(res.safeSharesAvailable).toBe(100)
    expect(res.totalFeeShares).toBe(100)
  })

  it('有费率阶梯时按持有天数匹配，安全份额不计费', () => {
    const fees = {
      redemptionFees: [
        { holdingPeriod: '小于7天', rate: '1.50%' },
        { holdingPeriod: '大于等于7天，小于30天', rate: '0.50%' },
        { holdingPeriod: '大于等于30天', rate: '0.00%' },
      ],
    }
    const res = estimateRedemptionFee({
      sellDate: '2026-01-20',
      sharesToSell: 230,
      recentTransactions: [
        { type: 'buy', date: '2026-01-18', shares: 50 }, // 2 天：1.5%
        { type: 'buy', date: '2026-01-10', shares: 100 }, // 10 天：0.5%
        { type: 'convert_in', date: '2025-12-01', shares: 80 }, // 50 天：0
      ],
      fees,
      currentShares: 230,
      currentMarketValue: 2300, // 净值 10
    })
    // FIFO：80 份旧份额安全，然后 100 份按 0.5%，最后 50 份按 1.5%
    expect(res.tiers.map(t => [t.rate, t.shares])).toEqual([
      [1.5, 50],
      [0.5, 100],
    ])
    expect(res.tiers[0]!.fee).toBeCloseTo(50 * 10 * 0.015, 5)
    expect(res.tiers[1]!.fee).toBeCloseTo(100 * 10 * 0.005, 5)
    expect(res.totalFee).toBeCloseTo(7.5 + 5, 5)
    expect(res.totalFeeShares).toBe(150)
    expect(res.safeShares).toBe(80)
    expect(res.safeSharesAvailable).toBe(80)
  })

  it('fIFO 顺序按交易日期升序消费', () => {
    const res = estimateRedemptionFee({
      sellDate: '2026-02-10',
      sharesToSell: 120,
      // 故意乱序传入：先买入的 2026-01-01 应先被消耗
      recentTransactions: [
        { type: 'buy', date: '2026-02-01', shares: 100 }, // 9 天
        { type: 'buy', date: '2026-01-01', shares: 100 }, // 40 天
      ],
      fees: {
        redemptionFees: [
          { holdingPeriod: '小于30天', rate: '0.50%' },
          { holdingPeriod: '大于等于30天', rate: '0.00%' },
        ],
      },
      currentShares: 200,
      currentMarketValue: 2000,
    })
    // 最早的 100 份安全，再从 2026-02-01 取 20 份按 0.5%
    expect(res.safeShares).toBe(100)
    expect(res.tiers).toEqual([
      { rate: 0.5, shares: 20, fee: 20 * 10 * 0.005 },
    ])
    expect(res.safeSharesAvailable).toBe(100)
  })

  it('只计算卖出份额内的安全份额，但 safeSharesAvailable 统计全部安全批次', () => {
    const res = estimateRedemptionFee({
      sellDate: '2026-02-10',
      sharesToSell: 30,
      recentTransactions: [
        { type: 'buy', date: '2026-01-01', shares: 100 },
        { type: 'buy', date: '2026-02-08', shares: 50 },
      ],
      fees: {
        redemptionFees: [
          { holdingPeriod: '小于7天', rate: '1.50%' },
          { holdingPeriod: '大于等于7天', rate: '0.00%' },
        ],
      },
      currentShares: 150,
      currentMarketValue: 1500,
    })
    expect(res.safeShares).toBe(30) // 本次卖出 30 份全部来自安全批次
    expect(res.safeSharesAvailable).toBe(100)
    expect(res.tiers).toEqual([])
    expect(res.totalFee).toBe(0)
  })

  it('无近期交易或日期非法时返回空结果', () => {
    expect(estimateRedemptionFee({ sellDate: '2026-01-01', sharesToSell: 10, recentTransactions: [] }))
      .toEqual({
        tiers: [],
        totalFee: 0,
        totalFeeShares: 0,
        safeShares: 0,
        safeSharesAvailable: 0,
      })
    expect(estimateRedemptionFee({
      sellDate: '',
      sharesToSell: 10,
      recentTransactions: [
        { type: 'buy', date: '2026-01-01', shares: 10 },
      ],
    }))
      .toEqual({
        tiers: [],
        totalFee: 0,
        totalFeeShares: 0,
        safeShares: 0,
        safeSharesAvailable: 0,
      })
  })
})
