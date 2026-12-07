/**
 * 16 · symbols.extend：派生服务实例
 *
 * 学什么
 *   1. `svc[Service.extend](props)` 派生一个新实例：原型不变，`props` 覆盖成自有成员。
 *   2. 普通服务走 `Object.create(this)` —— 共享原型与状态来源，不执行构造函数。
 *   3. 可调用服务走 `createCallable(name, this, tracker)` —— 派生结果**仍然是函数**，
 *      并复用同一个 tracker。
 *   4. 派生不影响原实例：改派生对象的字段不会写回原服务。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/16-extend/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    plain: Plain
    callable: Callable
  }
}

/** 普通服务。 */
class Plain extends Service {
  constructor(ctx: Context) {
    super(ctx, 'plain')
  }

  /** @returns 固定文本。 */
  hello(): string {
    return 'plain'
  }
}

/** 可调用服务：调用会累加。 */
class Callable extends Service {
  value = 0

  constructor(ctx: Context) {
    super(ctx, 'callable')
  }

  /**
   * @param n - 增量。
   * @returns 累加后的值。
   */
  [Service.invoke](n = 1): number {
    this.value += n
    return this.value
  }
}

const ctx = new Context()
await ctx.plugin({ name: 'plain-plugin', apply(c: Context) { new Plain(c) } })
await ctx.plugin({ name: 'callable-plugin', apply(c: Context) { new Callable(c) } })

// ─────────────────────────────────────────────────────────────
// 1. 普通服务：Object.create + Object.assign
// ─────────────────────────────────────────────────────────────
section('1. 普通服务派生')
const plain: any = ctx.plain
const derived: any = plain[Service.extend]({
  hello: () => 'derived',
  extra: 42,
})
console.log(`  derived !== 原实例            : ${derived !== plain}`)
// 派生是 `Object.create(this)`，而 extend 里的 this 正是调用它的那个代理，
// 所以派生物的原型就是 `plain` 这个代理本身（不是原始对象）
console.log(`  派生物的原型是调用者代理      : ${Object.getPrototypeOf(derived) === plain}`)
console.log(`  derived.hello()               : ${derived.hello()}`)
console.log(`  derived.extra                 : ${derived.extra}`)
console.log(`  原实例未受影响                : ${plain.hello()} / extra=${String(plain.extra)}`)

// ─────────────────────────────────────────────────────────────
// 2. 可调用服务：createCallable
// ─────────────────────────────────────────────────────────────
section('2. 可调用服务派生')
const callable: any = ctx.callable
const derivedCallable: any = callable[Service.extend]({})
console.log(`  typeof 派生物                 : ${typeof derivedCallable}`)
console.log(`  仍然可调用                    : ${derivedCallable(5)}`)
console.log(`  再调一次                      : ${derivedCallable(5)}`)
console.log(`  tracker 是同一个对象          : ${derivedCallable[symbols.tracker] === callable[symbols.tracker]}`)
console.log(`  原服务状态未受影响            : ${callable.value}`)

// ─────────────────────────────────────────────────────────────
// 3. 一步到位：给新派生加默认值
// ─────────────────────────────────────────────────────────────
section('3. 用派生做「定制副本」')
const ten: any = callable[Service.extend]({ value: 10 })
console.log(`  起始值 10 的副本调用          : ${ten(1)}`)
console.log(`  原服务仍是                    : ${callable.value}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 派生 = 「同一个类、另一份自有状态」，不新增 fiber、不重新注册。
// · 可调用服务的派生复用 tracker，所以 `ctx` 绑定与代理语义保持一致。
console.log('\n  · 源码：service.ts:68-76')
