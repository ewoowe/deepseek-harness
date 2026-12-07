/**
 * 30 · symbols.shadow：影子 ctx 与 defSite / useSite
 *
 * 学什么
 *   1. 进入服务的 getter / 方法 / setter / invoke 内部时，`this.ctx` 不再是普通 ctx，
 *      而是一个**影子 ctx**：自带 `symbols.shadow`。
 *   2. 影子把上下文拆成两个：
 *      · defSite = `ctx[symbols.shadow]`，服务定义处，决定**解析到哪个实现**；
 *      · useSite = `Object.getPrototypeOf(ctx)`，服务使用处，决定 **intercept / effect 归属**。
 *   3. 影子由 `createShadow`（`utils.ts:153`）造出，`extend`（`context.ts:102`）负责往下传。
 *   4. 外部持有的 ctx 永远不是影子；`noShadow` 服务与绕过代理的 raw 调用是例外。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/30-shadow/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    probe: Probe
    chrono: Chrono
  }
}

/** 判断一个 ctx 是不是影子。 */
const isShadow = (ctx: any): boolean => Object.hasOwn(ctx, symbols.shadow)

/** 一个用来观察两处归属的探测服务。 */
class Probe extends Service {
  constructor(ctx: Context) {
    super(ctx, 'probe')
  }

  /** getter：以影子为 this 执行；顺带读一个被 isolate 的服务。 */
  get viaGetter() {
    const logger: any = this.ctx.logger
    const chrono: any = (this.ctx as any).chrono
    return {
      defSite: logger[symbols.caller]?.fiber?.name ?? '(none)',
      useSite: logger.ctx?.fiber?.name ?? '(none)',
      same: logger[symbols.caller] === logger.ctx,
      thisCtxIsShadow: isShadow(this.ctx),
      chronoImpl: chrono.who(),
    }
  }

  /** 普通方法：同样以影子为 this 执行。 */
  viaMethod() {
    const logger: any = this.ctx.logger
    return {
      defSite: logger[symbols.caller]?.fiber?.name ?? '(none)',
      useSite: logger.ctx?.fiber?.name ?? '(none)',
      thisCtxIsShadow: isShadow(this.ctx),
    }
  }

  /** 影子继续向下派生，标记会被复制。 */
  get propagate() {
    const ctx: any = this.ctx
    return {
      self: isShadow(ctx),
      extend: isShadow(ctx.extend({})),
      isolate: isShadow(ctx.isolate('chrono', Symbol('probe'))),
      intercept: isShadow(ctx.intercept('logger', { name: 'probe' })),
    }
  }
}

/** 一个被 isolate 的服务，用来观察 defSite 是否主导解析。 */
class Chrono extends Service {
  tag: string

  constructor(ctx: Context, tag: string) {
    super(ctx, 'chrono')
    this.tag = tag
  }

  /** 实现标识。 */
  who(): string {
    return this.tag
  }
}

const root = new Context()
const scopeA = root.isolate('chrono', Symbol('a'))
const scopeB = root.isolate('chrono', Symbol('b'))
new Chrono(scopeA, 'chrono@a')
new Chrono(scopeB, 'chrono@b')
await scopeA.plugin({ name: 'probe-plugin', apply(c: Context) { new Probe(c) } })

// ─────────────────────────────────────────────────────────────
// 1. 进入服务内部，ctx 变成影子
// ─────────────────────────────────────────────────────────────
section('1. 服务内部 vs 外部')
console.log(`root 上是否影子        : ${isShadow(root)}`)
console.log(`root.extend() 是否影子 : ${isShadow(root.extend({}))}`)
console.log(`getter 内 this.ctx 是影子: ${root.probe.viaGetter.thisCtxIsShadow}`)
console.log(`方法内 this.ctx 是影子  : ${root.probe.viaMethod().thisCtxIsShadow}`)

// ─────────────────────────────────────────────────────────────
// 2. defSite / useSite 分离
// ─────────────────────────────────────────────────────────────
section('2. defSite 与 useSite')
console.log(`getter: ${JSON.stringify(root.probe.viaGetter)}`)
console.log('  defSite = 服务注册处（probe-plugin），useSite = 读取处（root）')

// ─────────────────────────────────────────────────────────────
// 3. 解析走 defSite
// ─────────────────────────────────────────────────────────────
section('3. 服务内部依赖按 defSite 解析')
console.log(`  A 直接读 chrono               : ${scopeA.chrono.who()}`)
console.log(`  B 直接读 chrono               : ${scopeB.chrono.who()}`)
console.log(`  从 A 读 probe 时内部 chronoImpl: ${root.probe.viaGetter.chronoImpl}`)
console.log(`  从 B 读 probe 时内部 chronoImpl: ${(scopeB.probe as any).viaGetter.chronoImpl}`)
console.log('  内部依赖跟着 defSite（always chrono@a），不随调用方隔离域改变')

// ─────────────────────────────────────────────────────────────
// 4. 影子向下传播
// ─────────────────────────────────────────────────────────────
section('4. 影子向下传播')
console.log(`  ${JSON.stringify(root.probe.propagate)}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 外部 ctx 不是影子；一旦进入服务的 getter/方法/setter/invoke，this.ctx 就是影子。
// · defSite 决定「解析到谁」，useSite 决定「配置从谁合并、effect 挂到谁」。
// · `noShadow: true` 的服务（logger 等）与 raw 调用不会造影子。
console.log('\n  · 判断入口：Object.hasOwn(ctx, symbols.shadow)')
