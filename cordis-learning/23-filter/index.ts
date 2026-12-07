/**
 * 23 · symbols.filter：事件派发的作用域过滤
 *
 * 学什么
 *   1. `ctx[symbols.filter]` 是一个可选谓词：事件派发时用它决定「这个监听器要不要收到」。
 *   2. 它是**临时**的：`ctx.reflect.notify(names, filter)` 造一个一次性 ctx 挂上 filter，
 *      再用它 emit `internal/service`。
 *   3. `global: true` 的监听器绕过过滤（`hook.global || !filter || filter(...)`）。
 *   4. 它和 `isolate` 的关系：默认过滤条件就是「双方 isolate 标签一致」。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/23-filter/index.ts
 */
import { Context, symbols } from '../cordis.ts'
import { section, tick } from '../lib.ts'

const root = new Context()
const scopeA = root.isolate('star', Symbol('a'))
const scopeB = root.isolate('star', Symbol('b'))

const received: string[] = []

// ─────────────────────────────────────────────────────────────
// 1. 三种监听器
// ─────────────────────────────────────────────────────────────
section('1. 三类监听器')
root.on('internal/service', (name: string) => { received.push(`root:${name}`) })
root.on('internal/service', (name: string) => { received.push(`global:${name}`) }, { global: true })
await scopeA.plugin({
  name: 'a-listener',
  apply(c: Context) {
    c.on('internal/service', (name: string) => { received.push(`A:${name}`) })
  },
})

// ─────────────────────────────────────────────────────────────
// 2. 在两个域里各提供一次服务
// ─────────────────────────────────────────────────────────────
// `provide` 在 fiber 激活时会 notify，filter 就是在这里起作用的
scopeA.reflect.provide('star', { from: 'a' })
scopeB.reflect.provide('star', { from: 'b' })
await tick()

section('2. 谁收到了')
console.log(`  收到的顺序: ${received.join('  ') || '(空)'}`)
console.log('  A 的监听器只收到 a 域的通知；root 的监听器不属于任何域，被过滤掉；global 全都收到')

// ─────────────────────────────────────────────────────────────
// 3. 自定义过滤
// ─────────────────────────────────────────────────────────────
section('3. 自己写 filter')
const hits: string[] = []
root.on('internal/service', (name: string) => { hits.push(name) })
root.reflect.notify(['star'], () => true)
await tick()
console.log(`  传 () => true 时收到: ${hits.join(', ') || '(空)'}`)
console.log('  filter 返回 true 表示「全部放行」，与默认的域比较逻辑相对')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · filter 属于「事件系统」而不是「服务解析」：它不决定服务能不能读到。
// · 默认实现：`ctx[symbols.isolate][name] === emitter.isolate[name]`。
// · 需要「无论域都收」时用 `{ global: true }`，不要依赖 filter。
console.log(`\n  · 符号：${String(symbols.filter)} · 源码：reflect.ts:368-386 / events.ts:190-192`)
