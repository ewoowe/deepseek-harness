/**
 * 14 · symbols.init：服务的初始化钩子
 *
 * 学什么
 *   1. 类式插件被 `ctx.plugin(Class)` 装载时，fiber 会 `new Class(ctx, config)`。
 *   2. `new` 之后、激活之前，fiber 会先跑 `instance[symbols.initHooks]`（见 25），
 *      再调用 `instance[symbols.init]()`。
 *   3. `[Service.init]()` 可以返回 Promise：fiber 会等它完成才算激活，
 *      所以「服务可用」晚于「构造函数返回」。
 *   4. 适合放需要异步准备、且必须先于消费者可见的工作（建连接、预热缓存）。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/14-init/index.ts
 */
import { Context, Service } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    widget: Widget
  }
}

/** 构造函数只做同步登记，异步准备放在 init 里。 */
class Widget extends Service {
  /** 执行轨迹，用来观察顺序。 */
  trace: string[] = []

  constructor(ctx: Context) {
    super(ctx, 'widget')
    this.trace.push('constructor')
  }

  /**
   * 初始化钩子：返回 Promise 会推迟激活。
   * @returns 准备完成的 promise。
   */
  [Service.init](): Promise<void> {
    this.trace.push('init 开始')
    return new Promise<void>((resolve) => { setTimeout(resolve, 20) }).then(() => {
      this.trace.push('init 完成')
    })
  }

  /** @returns 固定文本。 */
  hello(): string {
    return 'widget'
  }
}

const ctx = new Context()

// ─────────────────────────────────────────────────────────────
// 1. init 会推迟激活
// ─────────────────────────────────────────────────────────────
section('1. init 推迟激活')
const fiber = ctx.plugin(Widget)
console.log(`  plugin() 返回后立刻看 : ${stateLabel(fiber.state)}`)
await tick(5)
console.log(`  init 仍在等待时       : ${stateLabel(fiber.state)}`)
await fiber
console.log(`  await 之后            : ${stateLabel(fiber.state)}`)
console.log(`  执行顺序              : ${ctx.widget.trace.join(' → ')}`)

// ─────────────────────────────────────────────────────────────
// 2. 激活之后才可注入
// ─────────────────────────────────────────────────────────────
section('2. 消费者只在激活后才被唤醒')
await ctx.plugin({
  name: 'widget-consumer',
  inject: ['widget'],
  apply(c: Context) {
    console.log(`  消费者激活，读到 hello() = ${c.widget.hello()}`)
  },
})

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · init 是「类式插件」专属：函数式插件没有实例，自然也没有 init。
// · 它是 async 友好点：fiber 的激活等待 execute 返回的 promise。
// · 需要在 init 之前跑的注入型初始化，用装饰器产生的 initHooks（25 课）。
console.log('\n  · 源码：fiber.ts:278-284')
