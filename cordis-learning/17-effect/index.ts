/**
 * 17 · symbols.effect：effect 返回物上的诊断元数据
 *
 * 学什么
 *   1. `ctx.effect(fn, label)` 返回的 disposer 上挂着 `symbols.effect` 诊断树。
 *   2. 子节点怎么产生：**把内层 effect 的 disposer 作为外层回调的返回值**，
 *      外层 runner 收集它时会把 `dispose[symbols.effect]` 塞进 `meta.children`。
 *   3. 树只用于观测（`fiber.getEffects()` 就是读它）；释放顺序由 disposables 逆序决定。
 *   4. label 是唯一能让人读懂「这堆资源属于谁」的东西，值得每处都写。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/17-effect/index.ts
 */
import { Context, symbols } from '../cordis.ts'
import { section } from '../lib.ts'

const ctx = new Context()

// ─────────────────────────────────────────────────────────────
// 1. 建一棵 effect 树
// ─────────────────────────────────────────────────────────────
section('1. effect 树的形状')
const outer: any = ctx.effect(() => {
  const a = ctx.effect(() => () => { console.log('  inner-a 释放') }, 'inner-a')
  const b = ctx.effect(() => () => { console.log('  inner-b 释放') }, 'inner-b')
  // 关键：把内层 disposer 返回出去，它们才成为这棵树的 children
  return [a, b]
}, 'outer')

const meta: any = outer[symbols.effect]
console.log(`  outer 的 label        : ${meta.label}`)
console.log(`  children 数量         : ${meta.children.length}`)
console.log(`  children 的 label     : ${meta.children.map((child: any) => child.label).join(', ')}`)

// ─────────────────────────────────────────────────────────────
// 2. 官方读取入口
// ─────────────────────────────────────────────────────────────
section('2. fiber.getEffects()')
console.log(`  当前表里的 effect 树  : ${ctx.fiber.getEffects().map((item) => item.label).join(', ')}`)
console.log('  它读的就是这些 label + children，用于诊断「谁还活着 / 谁没释放」')

// ─────────────────────────────────────────────────────────────
// 3. 释放顺序与树无关
// ─────────────────────────────────────────────────────────────
section('3. 释放顺序')
await outer()
console.log('  实际顺序是 inner-b → inner-a（disposables 逆序），与 children 数组顺序无关')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 树节点 = { label, children }，纯数据，可序列化。
// · 想让子节点出现：把内层 disposer 作为返回值（或写进生成器 / async 返回值）。
// · 它不承担释放顺序语义。
console.log(`\n  · 符号：${String(symbols.effect)} · 源码：fiber.ts:472-482、542、596-598`)
