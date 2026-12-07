/**
 * 21 · symbols.mergeIntercept：多来源拦截元数据如何合并
 *
 * 学什么
 *   1. 拦截配置可能来自多层：调用方祖先链上的 `ctx.intercept()`、以及定义方 fiber 的 `inject` 元数据。
 *   2. 默认合并是 `Object.assign({}, ...values)`：**靠后的覆盖靠前的**。
 *   3. 覆盖 `[Service.mergeIntercept]` 可以自定义合并策略（例如数组拼接），
 *      这对「叠加型」配置（白名单、标签、插件列表）才是正确语义。
 *   4. 合并结果只在 `resolveIntercept()` 里出现；服务自己不用关心来源。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/21-merge-intercept/index.ts
 */
import { Context, Service } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    chain: Chain
    ledger: Ledger
  }
}

/** 叠加型配置：用数组表达「多来源都要保留」。 */
interface ChainIntercept {
  tags?: string[]
}

/** 覆盖型配置：同一字段后写覆盖先写。 */
interface LedgerIntercept {
  level?: number
}

/** 自定义合并：把各层的 tags 拼起来。 */
class Chain extends Service<ChainIntercept> {
  constructor(ctx: Context) {
    super(ctx, 'chain')
  }

  /**
   * @param values - 由低到高的各层配置。
   * @returns tags 拼接后的结果。
   */
  [Service.mergeIntercept](...values: ChainIntercept[]): ChainIntercept {
    return { tags: values.flatMap((value) => value.tags ?? []) }
  }

  /** @returns 当前可见的合并结果。 */
  seen(): ChainIntercept {
    return this[Service.resolveIntercept]()
  }
}

/** 使用默认合并（Object.assign）。 */
class Ledger extends Service<LedgerIntercept> {
  constructor(ctx: Context) {
    super(ctx, 'ledger')
  }

  /** @returns 当前可见的合并结果。 */
  seen(): LedgerIntercept {
    return this[Service.resolveIntercept]()
  }
}

const ctx = new Context()
await ctx.plugin({ name: 'services-plugin', apply(c: Context) { new Chain(c); new Ledger(c) } })

// ─────────────────────────────────────────────────────────────
// 1. 两层 intercept：数组叠加
// ─────────────────────────────────────────────────────────────
section('1. 自定义合并：数组叠加')
const layer1 = ctx.intercept('chain', { tags: ['root'] })
const layer2 = layer1.intercept('chain', { tags: ['child'] })
console.log(`  root 读（无 intercept）  : ${JSON.stringify(ctx.chain.seen())}`)
console.log(`  layer1 读                : ${JSON.stringify(layer1.chain.seen())}`)
console.log(`  layer2 读                : ${JSON.stringify(layer2.chain.seen())}`)
console.log('  两层都保留 —— flatMap 把 root 与 child 拼在一起')

// ─────────────────────────────────────────────────────────────
// 2. 默认合并：后写覆盖
// ─────────────────────────────────────────────────────────────
section('2. 默认合并：后写覆盖')
const l1 = ctx.intercept('ledger', { level: 1 })
const l2 = l1.intercept('ledger', { level: 2 })
console.log(`  layer1 读                : ${JSON.stringify(l1.ledger.seen())}`)
console.log(`  layer2 读                : ${JSON.stringify(l2.ledger.seen())}`)
console.log('  只有最后一个 level 值 —— Object.assign 的覆盖语义')

// ─────────────────────────────────────────────────────────────
// 3. 顺序规则
// ─────────────────────────────────────────────────────────────
section('3. 顺序规则')
console.log('  resolveIntercept 收集顺序：')
console.log('    1) 使用方 ctx 的 intercept 链：从最近的祖先往前，unshift 到数组最前')
console.log('    2) 定义方 fiber 的 inject 元数据：再 unshift 到最前（优先级最高）')
console.log('    3) merge.apply(this, values) 按这个顺序合并')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 默认 Object.assign 适合「标量配置」；叠加型配置必须覆盖 mergeIntercept。
// · 覆盖时必须返回新对象，不要就地改入参（入参是各层的原始配置）。
console.log('\n  · 源码：service.ts:86-88（默认实现）、service.ts:110（调用点）')
