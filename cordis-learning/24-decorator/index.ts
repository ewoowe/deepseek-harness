/**
 * 24 · symbols.decorator：装饰器把注入信息挂在哪里
 *
 * 学什么
 *   1. `@Inject(name)` 用在**类**上：把名字写进类的静态 `inject`，并打上 `symbols.checkProto`。
 *   2. 用在**方法**上：信息记在方法函数的 `symbols.decorator` 上，并注册一个初始化器。
 *   3. 初始化器把「等依赖就绪再调用这个方法」推进 `symbols.initHooks`（25 课）。
 *   4. 与方法装饰器相比，类装饰器只影响加载排期，不自动调用任何东西。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/24-decorator/index.ts
 */
import { Context, Inject, Service, symbols } from '../cordis.ts'
import { section, tick } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    vault: Vault
  }
}

/** 被依赖的服务。 */
class Vault extends Service {
  constructor(ctx: Context) {
    super(ctx, 'vault')
  }

  /** @returns 固定文本。 */
  read(): string {
    return 'vault-ok'
  }
}

/** 用装饰器声明「加载前排期」+「就绪后自动执行」。 */
@Inject('vault')
class Consumer {
  ctx: Context

  constructor(ctx: Context) {
    this.ctx = ctx
  }

  /** 依赖就绪后自动执行一次。 */
  @Inject('vault')
  boot(): void {
    console.log(`  装饰器方法执行，读到 ${this.ctx.vault.read()}`)
  }
}

const ctx = new Context()
await ctx.plugin({ name: 'vault-plugin', apply(c: Context) { new Vault(c) } })

// ─────────────────────────────────────────────────────────────
// 1. 类装饰器写了什么
// ─────────────────────────────────────────────────────────────
section('1. 类装饰器的产物')
const classInject: any = (Consumer as any).inject
// 装饰器写的是 `inject['vault'] = undefined`；JSON 会把 undefined 丢掉，所以看键名
console.log(`  静态 inject 的键          : ${JSON.stringify(Object.keys(classInject))}`)
console.log(`  带 checkProto 标记        : ${Boolean(classInject[symbols.checkProto])}`)
console.log(`  原型链上是否还有 inject   : ${String(Object.getPrototypeOf(classInject))}`)

// ─────────────────────────────────────────────────────────────
// 2. 方法装饰器写了什么
// ─────────────────────────────────────────────────────────────
section('2. 方法装饰器的产物')
const methodMeta: any = (Consumer.prototype.boot as any)[symbols.decorator]
console.log(`  方法上的 symbols.decorator: ${JSON.stringify(methodMeta)}`)
console.log(`  键名                      : ${Object.keys(methodMeta).join(', ')}`)

// ─────────────────────────────────────────────────────────────
// 3. 自动执行
// ─────────────────────────────────────────────────────────────
section('3. 依赖就绪后自动执行')
const fiber = ctx.plugin(Consumer)
await fiber
await tick()
console.log(`  Consumer fiber 状态       : ${String((fiber as any).state)}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 两个落点：类 → `inject` 静态字段；方法 → 方法函数上的 `symbols.decorator` + 初始化器。
// · 自动执行不是「每次调用都注入」，而是「激活时调用一次」，靠 initHooks 实现。
console.log('\n  · 源码：registry.ts:37-60')
