/**
 * 32 · symbols.original：穿透代理拿回原始对象
 *
 * 学什么
 *   1. `svc[symbols.original]` 就是代理背后的原始对象。
 *   2. 它是只读的：`Reflect.set(svc, symbols.original, x)` 返回 `false`。
 *   3. 拿回原始对象后调用方法会**丢掉上下文语义**：`this` 是原始对象，
 *      `this.ctx` 退化成注册时的 ctx（没有影子、没有 caller/useSite 拆分）。
 *   4. 因此它适合做身份判断、Map 键、序列化，不适合用来「绕开代理继续用服务」。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/32-original/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    tagged: Tagged
  }
}

let rawRef: any

/** 报告自己是不是原始对象、以及看到的 ctx 属于谁。 */
class Tagged extends Service {
  constructor(ctx: Context) {
    super(ctx, 'tagged')
  }

  /** @returns `this` 的身份与 ctx 归属。 */
  who() {
    return {
      thisIsRaw: this === rawRef,
      ctxFiber: this.ctx.fiber?.name ?? '(none)',
    }
  }
}

const ctx = new Context()
await ctx.plugin({ name: 'tagged-plugin', apply(c: Context) { new Tagged(c) } })

const svc: any = ctx.tagged
rawRef = svc[symbols.original]

// ─────────────────────────────────────────────────────────────
// 1. 代理 vs 原始对象
// ─────────────────────────────────────────────────────────────
section('1. 两个身份')
console.log(`  svc === svc[symbols.original] : ${svc === rawRef}`)
console.log(`  typeof svc                    : ${typeof svc}`)
console.log(`  raw 上自己带 tracker          : ${Object.hasOwn(rawRef, symbols.tracker)}`)

// ─────────────────────────────────────────────────────────────
// 2. 只读
// ─────────────────────────────────────────────────────────────
section('2. 写入被拒绝')
console.log(`  Reflect.set(svc, symbols.original, 1) : ${Reflect.set(svc, symbols.original, 1)}`)
console.log(`  仍然是原对象                           : ${svc[symbols.original] === rawRef}`)

// ─────────────────────────────────────────────────────────────
// 3. 直接调 raw 会丢上下文
// ─────────────────────────────────────────────────────────────
section('3. 调用位置不同，this 不同')
const viaProxy = svc.who()
const viaRaw = rawRef.who()
console.log(`  经代理调用: this 是原始=${viaProxy.thisIsRaw}  this.ctx.fiber=${viaProxy.ctxFiber}`)
console.log(`  直接调 raw: this 是原始=${viaRaw.thisIsRaw}  this.ctx.fiber=${viaRaw.ctxFiber}`)

// ─────────────────────────────────────────────────────────────
// 4. 适合拿它做什么
// ─────────────────────────────────────────────────────────────
section('4. 正确的用途')
const sameInstance = svc[symbols.original] === ctx.tagged[symbols.original]
console.log(`  两次代理读取指向同一个原始对象: ${sameInstance}`)
const keyed = new Map<any, string>([[rawRef, '以原始对象为键']])
console.log(`  Map 查找                        : ${keyed.get(svc[symbols.original])}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 仓库里有 7 个包用到它，主要用于「按原始对象判等 / 当作键」。
// · 想继续用服务能力，就走 `ctx.svc` 拿新代理，不要复用 raw。
console.log('\n  · 源码：utils.ts:178（get 返回 target）、utils.ts:208（set 拒绝）')
