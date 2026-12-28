# 数据口径与术语

> 本文档是项目内金额指标的统一口径说明。界面文案、接口字段、MCP 工具描述与测试以本文档为准；口径调整时请同步修改 `shared/cumulativeLoss.ts`、相关测试与本文档。
>
> 通用约定：金额单位为人民币元；"正数/负数"的盈亏方向按 A 股习惯展示（红涨绿跌）；"亏损"类指标单独约定正数=亏损、负数=盈利。

## 1. 持仓与资产

| 术语                                    | 定义 / 公式                                                                                          | 数据来源                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 可用现金                                | 账户里尚未买入基金的现金；买入扣减、卖出回款增加                                                     | `users.available_cash`                                                           |
| 持仓成本                                | 每只持仓 `成本价 × 份额` 的合计                                                                      | `holdings.cost_price × holdings.shares`                                          |
| 最新确认市值                            | `Σ(份额 × 最新确认净值)`，即按最新一期已确认净值计算的持仓市值                                       | `funds.yesterday_nav`（历史净值表最新一条）→ `HoldingSummary.totalHoldingAmount` |
| 预估总市值 / 持仓市值（首页"持仓市值"） | `Σ(份额 × 当前估值净值)`；估值新鲜时用今日估算净值，否则回退到最新确认净值                           | `HoldingSummary.totalEstimateAmount`                                             |
| 总资产                                  | `可用现金 + 预估总市值`                                                                              | `HoldingSummary.totalAssets`                                                     |
| 持有收益                                | `Σ(份额 × 最新确认净值 - 份额 × 成本价)`，即每只持仓"持有收益"之和；**按最新确认净值，不含今日估算** | 每只持仓 `holdingProfitAmount`；合计 `HoldingSummary.totalHoldingProfit`         |
| 持有收益率                              | `持有收益 ÷ 持仓成本 × 100%`（单只基金）                                                             | `holdingProfitRate`                                                              |
| 估算涨跌 / 收益                         | 单只基金今日估算涨跌幅与估算收益（`份额 × (今日估算净值 - 最新确认净值)`）                           | `Holding.percentageChange` / `holdingAmount` 对比 `todayEstimateAmount`          |
| 最新确认净值                            | 最新一期已确认的单位净值（盘中为上一交易日净值）                                                     | `funds.yesterday_nav`                                                            |
| 今日估算净值                            | 盘中自算估值（重仓股加权 / 金价 / 场内价），仅估值更新时间为今日且通过新鲜度校验时有效               | `funds.today_estimate_nav` + `today_estimate_update_time`                        |

## 2. 盈亏与收益

| 术语                     | 定义 / 公式                                                                                                                                                   | 数据来源 / 展示位置                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 今日预估盈亏             | 仅统计估值新鲜的持仓：`Σ(份额 × 今日估算净值 - 份额 × 最新确认净值)`；估值过期(非今日)的持仓不计入，`staleCount` 记录被排除数量。**不是自买入以来的累计盈亏** | `HoldingSummary.totalProfitLoss`；首页"预估总盈亏"、个人页/账户总览"今日预估盈亏"、MCP `summary.totalProfit` |
| 今日预估涨跌幅           | `今日预估盈亏 ÷ 被统计持仓的最新确认市值 × 100%`                                                                                                              | `HoldingSummary.totalPercentageChange`                                                                       |
| 昨日收益                 | `Σ(份额 × (最新确认净值 - 前一交易日净值))`，按当前份额回看已确认净值                                                                                         | `HoldingSummary.yesterdayProfit` / 单只 `Holding.yesterdayProfit`                                            |
| 昨日收益率               | `昨日收益 ÷ Σ(份额 × 前一交易日净值) × 100%`                                                                                                                  | `HoldingSummary.yesterdayProfitRate`                                                                         |
| 日收益（基金收益页）     | 盘中优先取今日估算收益 `estimateProfit`（标"估"）；否则取最近确认日收益 `dayProfit`                                                                           | `FundProfitRow.estimateProfit ?? dayProfit`                                                                  |
| 已落袋盈亏               | 卖出/转出/转换按 FIFO 回测得到的已实现盈亏（手工导入/直接清仓等无对应交易记录时按当前成本价近似）                                                             | `server/utils/profitHistory.ts`                                                                              |
| 累计收益（基金收益页）   | `持有收益 + 已落袋盈亏`；已清仓基金即其历史全部已落袋盈亏                                                                                                     | `FundProfitRow.totalProfit`；合计 `FundProfitsData.summary.totalProfit`                                      |
| 累计亏损                 | **用户录入口径**：正数=亏损，负数=盈利。`累计亏损 = 历史亏损 + 当前持仓亏损`，随当前持仓持有收益变化而动态变化                                                | 见第 3 节；`HoldingSummary.cumulativeLoss`                                                                   |
| 累计收益率（收益明细页） | 收益回测序列最后一点的累计收益率（历史交易 + 净值回测口径）                                                                                                   | `ProfitAnalysisData.summary.totalProfitRate`                                                                 |
| 最大回撤（收益明细页）   | 当前实现: 对累计盈亏序列追踪峰值后计算的最大回落比例（**不是净值回撤**）                                                                                      | `app/composables/useProfitMetrics.ts`                                                                        |

## 3. 累计亏损（重点）

### 3.1 三个量的关系（正数=亏损，负数=盈利）

- **当前持仓盈亏** = `持有收益合计` = `Σ(份额 × 最新确认净值 - 份额 × 成本价)` = `HoldingSummary.totalHoldingProfit`（正数=盈利、负数=亏损；按最新确认净值）。
- **当前持仓亏损** = `-当前持仓盈亏` = `-HoldingSummary.totalHoldingProfit`（正数=亏损）。
- **历史亏损**（持久化锚点）: 用户录入累计亏损时反推并存储，字段 `users.historical_loss`。
- **累计亏损** = `历史亏损 + 当前持仓亏损` = `历史亏损 - 当前持仓盈亏`。

### 3.2 录入与反推

用户每次编辑只填写**累计亏损总额**（含历史），接口按当前持仓持有收益反推历史锚点：

```
历史亏损 = 录入的累计亏损 + 当前持仓盈亏(totalHoldingProfit)
累计亏损(展示) = 历史亏损 - 当前持仓盈亏(totalHoldingProfit)
```

示例：当前持仓是亏损 2,000 元（`totalHoldingProfit = -2000`），用户录入累计亏损 10,000 元 → 历史亏损 = `10000 + (-2000) = 8000`；之后持仓持有收益变为 -2,500 时，累计亏损自动变为 `8000 - (-2500) = 10500`。

- 接口：`PUT /api/user/cumulative-loss`，请求体 `{ cumulativeLoss: number }`（只接受累计亏损总额，不接受直接改历史锚点）。
- 实现：`shared/cumulativeLoss.ts`（`buildCumulativeLossView` / `deriveHistoricalLoss`）。
- UI：账户 → 个人信息 → "累计亏损"可编辑；首页汇总卡、账户总览、个人信息页展示。
- 默认值：`historical_loss = 0`；未录入过历史亏损时，累计亏损 = 当前持仓亏损（若持仓盈利则为负数）。

### 3.3 注意区分

- **累计亏损 ≠ 今日预估盈亏（totalProfitLoss）**：后者只是当日估算波动，且仅统计估值新鲜的持仓。
- **累计亏损 ≠ 基金收益页的"累计收益合计"**：后者包含已清仓基金的全部已落袋盈亏，并且按确认净值/交易回测计算；累计亏损以用户录入的总额为锚点，历史部分由用户提供，当前部分只看当前持仓的持有收益。两者可能不同，不应互相替代。
- 累计亏损的"当前"部分按**最新确认净值**计算，不包含今日估算；如需反映盘中估算，请查看今日预估盈亏或首页估算涨跌列。

## 4. MCP / API 字段对照

| 界面指标       | MCP `get_portfolio` 字段      | 说明                             |
| -------------- | ----------------------------- | -------------------------------- |
| 今日预估盈亏   | `summary.totalProfit`         | 今日有效收益额（仅估值新鲜持仓） |
| 今日预估涨跌幅 | `summary.dayChangeRate`       | 单位 %                           |
| 昨日收益       | `summary.yesterdayProfit`     | 已确认净值口径                   |
| 昨日收益率     | `summary.yesterdayProfitRate` | 单位 %                           |
| 可用现金       | `summary.availableCash`       | 元                               |
| 总资产         | `summary.totalAssets`         | 元                               |
| 累计亏损       | 暂无 MCP 字段                 | 当前仅 Web 端展示/编辑           |

## 5. 维护约定

1. 新增/重命名金额指标时，先更新本文档，再改代码与界面文案。
2. 涉及"累计亏损/持有收益/今日预估盈亏"的计算，必须复用 `HoldingSummary` 的服务端口径，禁止在前端自行重算另一套。
3. 修改 `shared/cumulativeLoss.ts` 必须同步 `tests/cumulativeLoss.test.ts`。
4. `tests/uiHelpers.test.ts` 覆盖 `getErrorMessage` 与确认框状态机；新增 UI 基元时补充对应测试。
