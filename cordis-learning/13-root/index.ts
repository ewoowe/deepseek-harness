/**
 * 13 · symbols.root：整棵上下文树的根
 *
 * 学什么
 *   1. `ctx[Context.root]` 在任何子 ctx 上都指向**同一个根 ctx**（`Context.root === symbols.root`）。
 *   2. 根 ctx 上保存着全局登记表：`ctx[symbols.isolate]` 记录每个服务名的默认域标签。
 *   3. 它是「跨模块找到同一棵树」的最短路径，不需要层层传 ctx。
 *   4. 子 ctx 的 isolate map 都是 `Object.create(父 map)`，所以顺着原型链能一路读到根。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/13-root/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    star: Star
  }
}

/** 一个普通服务，用来制造 isolate 登记。 */
class Star extends Service {
  constructor(ctx: Context) {
    super(ctx, 'star')
  }
}

const ctx = new Context()
const child = ctx.extend({})

// ─────────────────────────────────────────────────────────────
// 1. 任意子 ctx 都能拿到根
// ─────────────────────────────────────────────────────────────
section('1. 根的身份')
console.log(`  Context.root === symbols.root : ${Context.root === symbols.root}`)
console.log(`  root[Context.root] === root   : ${(ctx as any)[Context.root] === ctx}`)
console.log(`  child[Context.root] === root  : ${(child as any)[Context.root] === ctx}`)
await ctx.plugin({
  name: 'root-probe',
  apply(c: Context) {
    console.log(`  插件 ctx[Context.root] === root: ${(c as any)[Context.root] === ctx}`)
  },
})

// ─────────────────────────────────────────────────────────────
// 2. 隔离域登记表存在根上
// ─────────────────────────────────────────────────────────────
section('2. 根上的 isolate 登记表')
await ctx.plugin({ name: 'star-plugin', apply(c: Context) { new Star(c) } })
const isolated = ctx.isolate('star')
await isolated.plugin({ name: 'star-in-isolated', apply(c: Context) { new Star(c) } })
const rootMap: any = (ctx as any)[symbols.isolate]
console.log(`  根 map 的键                    : ${JSON.stringify(Object.keys(rootMap))}`)
console.log(`  子 ctx 的 map 原型是根 map      : ${Object.getPrototypeOf((isolated as any)[symbols.isolate]) === rootMap}`)

// ─────────────────────────────────────────────────────────────
// 3. 因此 isolate 的默认标签能全局共享
// ─────────────────────────────────────────────────────────────
section('3. 默认标签的来源')
const shared = Symbol('same')
const a = ctx.isolate('star', shared)
const b = ctx.isolate('star', shared)
console.log(`  同 label 的两个域标签相同       : ${(a as any)[symbols.isolate].star === (b as any)[symbols.isolate].star}`)
console.log(`  根 map 里登记的是默认标签       : ${String(rootMap.star)}`)
console.log(`  默认标签由 provide 写入         : reflect.ts:333 \`??= Symbol(name)\``)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 需要「整棵树」的能力（全局配置、诊断、跨插件通道）时用 `ctx[Context.root]`。
// · 不要把它当万能：大多数场景应该用当前 ctx，否则会绕过 isolate。
console.log('\n  · 源码：context.ts:77、reflect.ts:333')
