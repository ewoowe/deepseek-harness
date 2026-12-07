/**
 * 18 · symbols.metadata：拦截元数据的「类型标记」
 *
 * 学什么
 *   1. `Service<T>` 的 T 通过 `declare [symbols.metadata]: T` 挂在类型上（**编译期**）。
 *   2. 它不产生运行时字段：`svc[Service.metadata]` 永远是 `undefined`。
 *   3. 它的用途是把「哪些服务可以 intercept、配置长什么样」写进类型系统：
 *      `InjectKey` 只包含带 metadata 的服务名，`ctx.intercept(name, config)` 的 config 由它约束。
 *   4. 运行时真正传值的是 intercept 链（19 课）与 `resolveIntercept`（20 课）。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/18-metadata/index.ts
 */
import { Context, Service, type InjectKey } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    gauge: Gauge
  }
}

/** 这个服务的 intercept 配置形状。 */
interface GaugeIntercept {
  level?: number
  label?: string
}

/** 带类型的服务：`Service<GaugeIntercept>` 就是声明了 metadata。 */
class Gauge extends Service<GaugeIntercept> {
  constructor(ctx: Context) {
    super(ctx, 'gauge')
  }

  /** @returns 当前生效的 intercept 配置，以及被擦除的 metadata 字段。 */
  read() {
    return {
      intercept: this[Service.resolveIntercept](),
      runtimeMetadata: (this as any)[Service.metadata],
    }
  }
}

const ctx = new Context()
await ctx.plugin({ name: 'gauge-plugin', apply(c: Context) { new Gauge(c) } })

// ─────────────────────────────────────────────────────────────
// 1. metadata 不是运行时字段
// ─────────────────────────────────────────────────────────────
section('1. 类型有，运行时没有')
console.log(`  符号本身                : ${String(Service.metadata)}`)
console.log(`  svc[Service.metadata]   : ${String((ctx.gauge as any)[Service.metadata])}`)
console.log(`  自有属性里有它吗        : ${Object.hasOwn(ctx.gauge as any, Service.metadata)}`)

// ─────────────────────────────────────────────────────────────
// 2. 它约束 intercept 的类型
// ─────────────────────────────────────────────────────────────
section('2. 用 intercept 传值')
const scoped = ctx.intercept('gauge', { level: 3, label: 'from-scope' })
await scoped.plugin({
  name: 'gauge-consumer',
  inject: ['gauge'],
  apply(c: Context) {
    console.log(`  消费者读到的             : ${JSON.stringify(c.gauge.read())}`)
  },
})

// ─────────────────────────────────────────────────────────────
// 3. 编译期约束
// ─────────────────────────────────────────────────────────────
// 「哪些服务能被 intercept」由 InjectKey 决定：带 metadata 的进得去，不带的进不去。
// 这两行本身就是类型断言，声明一旦被删掉，tsc 会直接报错。
section('3. 编译期约束')
const gaugeIsInterceptable: 'gauge' extends InjectKey ? true : false = true
const reflectIsInterceptable: 'reflect' extends InjectKey ? true : false = false
console.log(`  'gauge' 在 InjectKey 里       : ${gaugeIsInterceptable}`)
console.log(`  'reflect' 在 InjectKey 里     : ${reflectIsInterceptable}`)
console.log('  注意：仓库还留了一个宽松重载 intercept(name, config: any)，所以运行时不会拦；类型提示走的是 InjectKey 那个')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · metadata 是纯类型标记：决定「谁能被 intercept」以及「配置长什么样」。
// · 值的实际流动：注册方 ctx.intercept → 使用方 resolveIntercept → mergeIntercept 合并。
console.log('\n  · 源码：service.ts:30 `declare [symbols.metadata]: T`')
