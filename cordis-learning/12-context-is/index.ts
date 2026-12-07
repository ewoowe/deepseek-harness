/**
 * 12 · Context.is：靠 brand 符号判断「这是不是一个 ctx」
 *
 * 学什么
 *   1. `Context.is(value)` 判的是 **brand 符号**，不是 `instanceof Context`。
 *   2. brand 键是全局符号 `Symbol.for('cordis.is')`，所以跨 realm、跨多份 cordis 副本都成立。
 *   3. 它不在 `symbols` 表里 —— `Context.is` 这个函数对象自己就是键（靠 `Symbol.toPrimitive` 转成符号）。
 *   4. 因此它比 `instanceof` 更可靠：代理、影子 ctx、被复制的副本都能通过。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/12-context-is/index.ts
 */
import { Context, symbols } from '../cordis.ts'
import { section } from '../lib.ts'

const ctx = new Context()
const child = ctx.extend({})

// ─────────────────────────────────────────────────────────────
// 1. 判定结果
// ─────────────────────────────────────────────────────────────
section('1. 判定结果')
console.log(`  Context.is(root)            : ${Context.is(ctx)}`)
console.log(`  Context.is(child)           : ${Context.is(child)}`)
console.log(`  Context.is({})              : ${Context.is({})}`)
console.log(`  Context.is(null)            : ${Context.is(null)}`)
console.log(`  root instanceof Context     : ${ctx instanceof Context}`)
console.log(`  child instanceof Context    : ${child instanceof Context}`)

// ─────────────────────────────────────────────────────────────
// 2. brand 键是什么
// ─────────────────────────────────────────────────────────────
section('2. brand 键')
const brand = (Context.is as any)[Symbol.toPrimitive]()
console.log(`  Context.is 转成的符号       : ${String(brand)}`)
console.log(`  与 Symbol.for('cordis.is') 同值: ${brand === Symbol.for('cordis.is')}`)
console.log(`  Context.prototype 上有它    : ${Context.prototype[brand] === true}`)

// ─────────────────────────────────────────────────────────────
// 3. 伪造：brand 是可达的
// ─────────────────────────────────────────────────────────────
section('3. 伪造一个通过判定的对象')
const fake = { [Symbol.for('cordis.is')]: true }
console.log(`  Context.is(fake)            : ${Context.is(fake)}`)
console.log('  说明它是「鸭子类型」：认符号不认类，所以跨包副本也能互通')

// ─────────────────────────────────────────────────────────────
// 4. 与 instanceof 的差别
// ─────────────────────────────────────────────────────────────
section('4. 为什么不用 instanceof')
console.log(`  影子 ctx 也是 ctx 吗        : ${Context.is(ctx.extend({}))}`)
console.log(`  instanceof 跨 realm 会失效  : 另一份 cordis 的 Context 原型不同`)
console.log(`  symbols 表里有 is 吗        : ${'is' in symbols}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 需要「判断某值是不是 ctx」时用 `Context.is`，不要用 `instanceof`。
// · 需要「判断是否同一棵树」时比较 `ctx[Context.root]`（13 课）。
console.log('\n  · 源码：context.ts:63-70')
