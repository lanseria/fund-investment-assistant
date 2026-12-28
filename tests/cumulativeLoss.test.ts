import { describe, expect, it } from 'vitest'
import { buildCumulativeLossView, deriveHistoricalLoss } from '../shared/cumulativeLoss'

describe('deriveHistoricalLoss', () => {
  it('当前持仓亏损时, 历史亏损 = 累计亏损 - 当前持仓亏损', () => {
    // 当前持仓累计持有收益 -2000 (即当前持仓亏损 2000), 用户录入累计亏损 10000
    expect(deriveHistoricalLoss(10000, -2000)).toBe(8000)
  })

  it('当前持仓盈利时, 历史亏损 = 累计亏损 + 当前持仓盈利', () => {
    // 当前持仓累计持有收益 +300 (即当前持仓盈利 300), 用户录入累计亏损 10000
    expect(deriveHistoricalLoss(10000, 300)).toBe(10300)
  })

  it('无持仓/当前持有收益为 0 时, 历史亏损等于录入的累计亏损', () => {
    expect(deriveHistoricalLoss(5000, 0)).toBe(5000)
    expect(deriveHistoricalLoss(5000, null)).toBe(5000)
  })

  it('支持录入负数(累计盈利) 与小数', () => {
    expect(deriveHistoricalLoss(-1500.5, -300.25)).toBe(-1800.75)
    expect(deriveHistoricalLoss(1234.5678, -100.12345)).toBe(1134.4444)
  })

  it('用当前持仓累计持有收益(非今日预估盈亏)推导与展示', () => {
    // 真实场景: 当前持仓持有收益合计 -108320.1062, 用户录入累计亏损 100000
    const holdingProfit = -108320.1062
    const historical = deriveHistoricalLoss(100000, holdingProfit)
    expect(historical).toBe(-8320.1062)
    const view = buildCumulativeLossView(historical, holdingProfit)
    expect(view.currentLoss).toBe(108320.1062)
    expect(view.cumulativeLoss).toBe(100000)
  })
})

describe('buildCumulativeLossView', () => {
  it('累计亏损 = 历史亏损 + 当前持仓亏损, 且与录入值闭环', () => {
    const view = buildCumulativeLossView(8000, -2000)
    expect(view).toEqual({
      historicalLoss: 8000,
      holdingProfit: -2000,
      currentLoss: 2000,
      cumulativeLoss: 10000,
    })
  })

  it('当前持仓盈利时, 当前持仓亏损为负, 累计亏损相应减少', () => {
    const view = buildCumulativeLossView(8000, 300)
    expect(view.currentLoss).toBe(-300)
    expect(view.cumulativeLoss).toBe(7700)
  })

  it('行情变化时累计亏损动态变化, 历史锚点保持不变', () => {
    const first = buildCumulativeLossView(8000, -2000)
    const second = buildCumulativeLossView(8000, -4500)
    expect(second.historicalLoss).toBe(first.historicalLoss)
    expect(second.cumulativeLoss).toBe(12500)
  })

  it('历史锚点缺省按 0 处理', () => {
    expect(buildCumulativeLossView(undefined, -100).cumulativeLoss).toBe(100)
    expect(buildCumulativeLossView(null, 0).cumulativeLoss).toBe(0)
  })

  it('修改累计亏损后再次反推, 保持录入值闭环', () => {
    const holdingProfit = -2500
    const newHistorical = deriveHistoricalLoss(9000, holdingProfit)
    expect(newHistorical).toBe(6500)
    expect(buildCumulativeLossView(newHistorical, holdingProfit).cumulativeLoss).toBe(9000)
  })
})
