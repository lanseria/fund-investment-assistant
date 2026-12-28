import BigNumber from 'bignumber.js'

/**
 * 累计亏损口径 (统一约定):
 * - 金额单位: 元; 正数表示亏损, 负数表示盈利。
 * - 当前持仓盈亏(holdingProfit): 当前所有持仓的"持有收益"合计
 *   = Σ(份额 × 最新确认净值 - 份额 × 成本价) = Σ(持有收益), 与持仓列表"持有收益"同口径;
 *   正数=盈利, 负数=亏损。注意: 它不是"今日预估盈亏"(HoldingSummary.totalProfitLoss)。
 * - 当前持仓亏损(currentLoss): holdingProfit 的相反数 (正数=亏损, 负数=盈利)。
 * - 历史亏损(historicalLoss): 用户录入累计亏损时反推并持久化的"过去亏损"锚点。
 * - 累计亏损(cumulativeLoss): 历史亏损 + 当前持仓亏损, 随持仓持有收益变化动态变化。
 *
 * 录入公式: historicalLoss = cumulativeLoss + holdingProfit
 * 展示公式: cumulativeLoss = historicalLoss - holdingProfit
 */

/** 保留 4 位小数, 与数据库 numeric(18,4) 精度一致 */
function round4(value: BigNumber): number {
  return value.decimalPlaces(4, BigNumber.ROUND_HALF_UP).toNumber()
}

export interface CumulativeLossView {
  /** 历史累计亏损 (正数=亏损, 负数=盈利) */
  historicalLoss: number
  /** 当前持仓累计持有收益合计 (正数=盈利, 负数=亏损; 按最新确认净值) */
  holdingProfit: number
  /** 当前持仓亏损 (正数=亏损, 负数=盈利) = -holdingProfit */
  currentLoss: number
  /** 累计亏损 = 历史亏损 + 当前持仓亏损 */
  cumulativeLoss: number
}

/** 由历史亏损锚点 + 当前持仓累计持有收益, 动态合成累计亏损视图 */
export function buildCumulativeLossView(
  historicalLoss: number | string | null | undefined,
  holdingProfit: number | string | null | undefined,
): CumulativeLossView {
  const historical = new BigNumber(historicalLoss ?? 0)
  const profit = new BigNumber(holdingProfit ?? 0)
  const currentLoss = profit.negated()
  return {
    historicalLoss: round4(historical),
    holdingProfit: round4(profit),
    currentLoss: round4(currentLoss),
    cumulativeLoss: round4(historical.plus(currentLoss)),
  }
}

/**
 * 用户输入"累计亏损"总额后, 反推应存的历史亏损锚点。
 * 例: 当前持仓累计亏损 2000 元(holdingProfit = -2000), 用户输入累计亏损 10000 元,
 *     则历史亏损 = 10000 + (-2000) = 8000 元。
 */
export function deriveHistoricalLoss(
  cumulativeLoss: number | string,
  holdingProfit: number | string | null | undefined,
): number {
  return round4(new BigNumber(cumulativeLoss).plus(new BigNumber(holdingProfit ?? 0)))
}
