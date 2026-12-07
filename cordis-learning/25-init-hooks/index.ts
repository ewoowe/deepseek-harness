/**
 * 25 · symbols.initHooks：延迟初始化队列
 *
 * 学什么
 *   1. 方法装饰器（`@Inject`）会在实例构造完成后，把「等依赖再执行」的闭包推进
 *      `instance[symbols.initHooks]` 数组。
 *   2. fiber 在 `new` 之后、`init` 之前**同步遍历**这个数组并调用每个 hook。
 *   3. 每个 hook 通过 `ctx.inject(deps, cb)` 派生子 fiber —— 方法真正执行发生在
 *      依赖就绪之后，而不是激活瞬间。
 *   4. 顺序固定：构造 → hooks → init → 激活（14 课看过 init 的位置）。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/25-init-hooks/index.ts
 */
import { Context, Inject, Service, symbols } from '../cordis.ts'
import { section, tick } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    depot: Depot
  }
}

/** 被依赖的服务。 */
class Depot extends Service {
  constructor(ctx: Context) {
    super(ctx, 'depot')
  }

  /** @returns 固定文本。 */
  status(): string {
    return 'ready'
  }
}

const order: string[] = []
let instance: any

/** 带两个装饰方法的消费者。 */
class Consumer {
  ctx: Context

  constructor(ctx: Context) {
    this.ctx = ctx
    instance = this
    order.push('constructor')
  }

  /** 依赖就绪后执行。 */
  @Inject('depot')
  first(): void {
    order.push('first')
    console.log(`  first 执行，depot = ${this.ctx.depot.status()}`)
  }

  /** 同样依赖就绪后执行。 */
  @Inject('depot')
  second(): void {
    order.push('second')
    console.log(`  second 执行，depot = ${this.ctx.depot.status()}`)
  }
}

const ctx = new Context()

// ─────────────────────────────────────────────────────────────
// 1. hooks 在激活时被消费
// ─────────────────────────────────────────────────────────────
section('1. hooks 的排队与消费')
await ctx.plugin(Depot)
const fiber = ctx.plugin(Consumer)
await tick(0) // 等构造完成（构造函数在微任务里跑）
const hooks: any[] = instance?.[symbols.initHooks] ?? []
console.log(`  构造完成后 hooks 数量     : ${hooks.length}（两个装饰方法各一个）`)
console.log(`  hook 是函数吗             : ${hooks.every((hook) => typeof hook === 'function')}`)
await fiber
await tick(5)
console.log(`  执行顺序                  : ${order.join(' → ')}`)

// ─────────────────────────────────────────────────────────────
// 2. 依赖缺失时方法不执行
// ─────────────────────────────────────────────────────────────
section('2. 依赖缺失时只停住子 fiber')
const beforeFirst = order.filter((item) => item === 'first').length
const late = new Context()
const lateFiber = late.plugin(Consumer)
await tick(5)
console.log(`  没有 depot 依赖时父 fiber  : ${String((lateFiber as any).state)}（构造成功，装饰方法未跑）`)
console.log(`  first 是否被执行          : ${order.filter((item) => item === 'first').length > beforeFirst}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · hooks 只是「排期」；真正的依赖等待由 `ctx.inject(deps, cb)` 派生的子 fiber 承担。
// · 多个装饰方法 = 多个 hook = 多个子 fiber，互不阻塞。
// · hooks 激活后仍留在实例上（可读，但不会自动重跑）。
console.log('\n  · 源码：registry.ts:48-55（排队）、fiber.ts:281-284（消费）')
