/**
 * 33 · symbols.receiver：命名空间属性访问时「用户拿着谁」
 *
 * 学什么
 *   1. `ctx.accessor(name, { get(receiver) })` 的第一个参数就是 receiver。
 *   2. 括号形式 `ctx['svc.attr']` 拿不到它（`undefined`）；点号形式
 *      `ctx.svc.attr` 会把它传进来 —— 因为点号访问经过服务的 traceable 代理。
 *   3. receiver 只活在一次属性访问期间：它由 `withProp(...)` 临时注入，
 *      不写回 ctx，也不是状态。
 *   4. 框架里它是「还原用户真正持有的对象」的唯一途径：`receiver[symbols.original]`
 *      就是原始实例。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/33-receiver/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    origin: Origin
    'origin.receiver': string
  }
}

/** 一个普通服务：点号访问 `origin.receiver` 时它是「用户拿着的对象」。 */
class Origin extends Service {
  constructor(ctx: Context) {
    super(ctx, 'origin')
  }
}

const ctx = new Context()
await ctx.plugin({ name: 'origin-plugin', apply(c: Context) { new Origin(c) } })

/** 记录两次访问看到的 receiver。 */
const seen: Array<{ by: string, receiver: unknown }> = []

ctx.accessor('origin.receiver', {
  get(receiver) {
    seen.push({ by: '?', receiver })
    return receiver === undefined ? 'undefined' : 'object'
  },
})

// ─────────────────────────────────────────────────────────────
// 1. 两种拼写，receiver 不同
// ─────────────────────────────────────────────────────────────
section('1. 括号形式 vs 点号形式')
const byBracket = ctx['origin.receiver']
const byDot = (ctx.origin as any).receiver
seen[0].by = 'bracket'
seen[1].by = 'dot'
console.log(`  ctx['origin.receiver'] → ${byBracket}`)
console.log(`  ctx.origin.receiver    → ${byDot}`)
console.log(`  括号形式 receiver      : ${String(seen[0].receiver)}`)
console.log(`  点号形式 receiver      : ${String(seen[1].receiver)}（类型 ${typeof seen[1].receiver}）`)

// ─────────────────────────────────────────────────────────────
// 2. receiver 能还原出原始实例
// ─────────────────────────────────────────────────────────────
section('2. receiver 里能拿到什么')
const got: any = seen[1].receiver
console.log(`  receiver[symbols.original] 存在: ${got[symbols.original] !== undefined}`)
console.log(`  原始实例 instanceof Origin     : ${got[symbols.original] instanceof Origin}`)
console.log(`  receiver 自己的 tracker        : ${JSON.stringify(got[symbols.tracker])}`)

// ─────────────────────────────────────────────────────────────
// 3. receiver 不是状态
// ─────────────────────────────────────────────────────────────
section('3. receiver 只活在一次访问里')
console.log(`  ctx['origin.receiver'] 再读一次 : ${ctx['origin.receiver']}`)
console.log(`  两次读取是同一个对象吗          : ${seen[1].receiver === ctx['origin.receiver']}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · accessor 的 get 由 `ReflectService.handler` 调用：`def.get.call(ctx, ctx[symbols.receiver], error)`。
// · `symbols.receiver` 由 proxy 的 get 陷阱在重定向时注入（`withProp(ctx, symbols.receiver, receiver)`）。
// · 它适合做「按调用方不同而不同」的视图，不适合存状态。
console.log('\n  · 源码：reflect.ts:201、utils.ts:187')
