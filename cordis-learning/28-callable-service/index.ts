/**
 * 28 · 可调用服务（callable service）
 *
 * 学什么
 *   1. 服务对象本身可以**是函数**：既能 `ctx.tally.add(2)`，又能 `ctx.tally(5)`。
 *   2. 触发条件只有一条：类原型上有 `[Service.invoke]` 方法（`symbols.invoke`）。
 *      构造函数会把实例换成一个函数对象，`new` 拿到的就是它。
 *   3. 类型侧要「类 + 接口合并」：类给方法，接口给调用签名，否则 `ctx.tally(5)` 不是 callable。
 *   4. invoke 体里的 `this` 是一个 traceable proxy：`this.ctx` 是**调用方**上下文，
 *      `this[symbols.caller]` 才是**定义方**上下文（`ctx.logger` 靠它取 fiber 名）。
 *   5. 没有 `[Service.invoke]` 的服务是普通对象：`typeof ctx.clock === 'object'`，调用会抛错。
 *
 * 命名为什么叫 tally
 *   同一份 tsconfig 下所有示例共用一个 `Context` 类型，ctx 属性名是全程序唯一的。
 *   07 已经用了 `ctx.counter`，这里若也叫 counter，两个不同的类型声明会撞在一起
 *   （TS2717）。所以本课用 `ctx.tally`，顺便记住这条约束。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/28-callable-service/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

// 给 Context 补上服务类型，消费者里才能写 c.tally
declare module '../cordis.ts' {
  interface Context {
    tally: Tally
    clock: Clock
  }
}

/**
 * 调用签名。类声明（下面）与接口声明合并成一个类型：
 * 类提供 `add` / `total`，接口提供「可以当函数调用」。
 *
 * 真实插件里也是这么写的，见 vendor/http/src/index.ts 的 `interface Http`：
 *
 *     export interface Http {
 *       (url: string | URL, config?: Http.RequestConfig): Promise<Response>
 *       get: Http.Request1
 *       ...
 *     }
 */
interface Tally {
  (step?: number): number
}

/** 一个既能当对象用、又能当函数用的服务。 */
class Tally extends Service {
  /** 服务内部状态：函数身份和对象身份共享同一份数据。 */
  total = 0
  /** 最近一次调用来自哪个 fiber，用来证明 `this.ctx` 是调用方。 */
  lastCaller = '(未调用)'

  /**
   * @param ctx - 注册到哪个上下文。
   * @param name - 服务名，默认 `tally`。
   */
  constructor(ctx: Context, name = 'tally') {
    super(ctx, name)
  }

  /**
   * 调用体。`ctx.tally(5)` 走这里，`ctx.tally.add(2)` 不走这里。
   * @param step - 本次增量。
   * @returns 累加后的总数。
   */
  [Service.invoke](step = 1): number {
    // this.ctx 由 tracker.property 指向「调用方的上下文」
    this.lastCaller = this.ctx.fiber?.name ?? '(root)'
    this.total += step
    return this.total
  }

  /**
   * 普通方法，和 `[Service.invoke]` 共存于同一个对象。
   * @param n - 本次增量。
   * @returns 累加后的总数。
   */
  add(n: number): number {
    this.total += n
    return this.total
  }
}

/**
 * 故意用宽类型调用，用来演示「不可调用对象」在运行时抛 TypeError。
 * @param value - 任意值。
 * @returns 被调用的结果（这里永远走不到）。
 */
function callAnyway(value: unknown): unknown {
  return (value as () => unknown)()
}

/** 对照组：没有 `[Service.invoke]`，所以不是函数对象。 */
class Clock extends Service {
  constructor(ctx: Context) {
    super(ctx, 'clock')
  }

  /** 当前时间戳。 */
  now(): number {
    return Date.now()
  }
}

const ctx = new Context()

// ─────────────────────────────────────────────────────────────
// 1. 构造之后，服务就已经是函数了
// ─────────────────────────────────────────────────────────────
const providerFiber = ctx.plugin(Tally)
await providerFiber
section('1. 服务的两种身份')
console.log(`提供者 fiber：${stateLabel(providerFiber.state)}`)
console.log(`typeof ctx.tally：${typeof ctx.tally}`)
console.log(`ctx.tally.name：${ctx.tally.name}`)
console.log(`ctx.tally instanceof Tally：${String(ctx.tally instanceof Tally)}`)
// instanceof 之所以成立，靠的是 Service 自定义的 Symbol.hasInstance：
// 原型链上放的是 Tally.prototype 的**副本**，所以普通 instanceof 会失败。

// ─────────────────────────────────────────────────────────────
// 2. 同一个对象，两种调用方式
// ─────────────────────────────────────────────────────────────
section('2. 调用与属性')
console.log(`ctx.tally(5)     → ${ctx.tally(5)}`)
console.log(`ctx.tally.add(2) → ${ctx.tally.add(2)}`)
console.log(`ctx.tally(1)     → ${ctx.tally(1)}`)

// ─────────────────────────────────────────────────────────────
// 3. invoke 里的 this.ctx 是「调用方」
// ─────────────────────────────────────────────────────────────
const consumer = {
  name: 'consumer',
  inject: ['tally'],
  apply(c: Context) {
    c.tally(10)
  },
}

await ctx.plugin(consumer)
section('3. this 指向谁')
console.log(`最近一次 invoke 来自：${ctx.tally.lastCaller}`)
console.log(`（在 root 上直接调用时显示 (root)，因为 root 没有 fiber 名）`)

// ─────────────────────────────────────────────────────────────
// 4. 对照组：不可调用服务
// ─────────────────────────────────────────────────────────────
ctx.plugin(Clock)
await tick()
section('4. 对照组')
console.log(`typeof ctx.clock：${typeof ctx.clock}`)
console.log(`ctx.clock.now() 可用：${typeof ctx.clock.now() === 'number'}`)
try {
  // 不是函数，所以调用会在运行时报 TypeError
  callAnyway(ctx.clock)
} catch (error) {
  console.log(`调用 ctx.clock() 抛出：${(error as Error).constructor.name}`)
}

// ─────────────────────────────────────────────────────────────
// 5. 服务随 fiber 消失
// ─────────────────────────────────────────────────────────────
providerFiber.dispose()
await tick()
section('5. 卸载提供者')
console.log(`提供者 fiber：${stateLabel(providerFiber.state)}`)
console.log(`ctx.get('tally')：${String(ctx.get('tally'))}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · `[Service.invoke]` 决定服务是不是函数对象；有它就是 callable，没有就是普通对象。
// · 函数对象的原型链是「类原型副本 → Function.prototype」，所以 instanceof 走 Service 的自定义实现。
// · invoke 里的 this 是 proxy：读 `ctx` 得到调用方上下文，读 `symbols.caller` 得到定义方。
// · 类型上别忘接口合并；只有类没有调用签名时，`ctx.tally(1)` 在 tsc 里直接报错。
console.log(`\n  · invoke 符号：${String(symbols.invoke)}`)
