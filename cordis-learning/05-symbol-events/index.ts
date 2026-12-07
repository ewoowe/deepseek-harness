/**
 * 05 · Symbol 事件：用 Symbol 作为事件名
 *
 * 学什么
 *   1. 事件名不一定是字符串，也可以是 Symbol。
 *   2. Symbol 事件不会和字符串事件重名，适合插件内部、私有协议。
 *   3. `Symbol('x')` 每次都是新值；`Symbol.for('x')` 使用全局注册表，可跨模块共享。
 *   4. 五种派发模式对 Symbol 事件同样适用。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/05-symbol-events/index.ts
 */
import { Context } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Events {
    'demo/local-notice': (value: string) => void
  }
}

// 私有事件：只有持有这个 Symbol 的代码才能订阅/触发。
const localNotice = Symbol('demo/local-notice')

// 共享事件：不同模块只要调用 Symbol.for 同一个字符串，就能拿到同一个 Symbol。
const sharedNotice = Symbol.for('demo/shared-notice')
const sharedNoticeAgain = Symbol.for('demo/shared-notice')

const ctx = new Context()

section('1. Symbol 事件不会被字符串事件冒名')
ctx.on(localNotice, (value: string) => {
  console.log(`  [symbol] 收到：${value}`)
})
ctx.on('demo/local-notice', (value: string) => {
  console.log(`  [string] 收到：${value}（这是另一个事件）`)
})

ctx.emit(localNotice, '私有消息')
ctx.emit('demo/local-notice', '字符串消息')

section('2. Symbol.for 跨模块共享')
console.log(`  Symbol("x") === Symbol("x")：${String(Symbol('x') === Symbol('x'))}`)
console.log(`  Symbol.for("x") === Symbol.for("x")：${String(Object.is(sharedNotice, sharedNoticeAgain))}`)

ctx.on(sharedNoticeAgain, (value: string) => {
  console.log(`  [shared] 收到：${value}`)
})
ctx.emit(sharedNotice, '用另一个 Symbol.for 变量触发')

section('3. Symbol 事件也可以使用五种派发模式')
const transform = Symbol('demo/transform')
const vote = Symbol('demo/vote')

ctx.on(transform, (text: string, next: () => string) => `【${next()}】`)
ctx.on(transform, (text: string, next: () => string) => `${next()}！`)
console.log(`  waterfall：${ctx.waterfall(transform, '原文', () => '内核')}`)

ctx.on(vote, () => {
  console.log('  [vote] 第一个监听器：不表态')
  return undefined
})
ctx.on(vote, () => {
  console.log('  [vote] 第二个监听器：同意')
  return 'yes'
})
ctx.on(vote, () => {
  console.log('  [vote] 第三个监听器：不会执行')
  return 'no'
})
console.log(`  bail：${String(ctx.bail(vote))}`)

section('4. 小结')
console.log('  · Symbol 事件适合私有协议；共享时用 Symbol.for。')
console.log('  · 事件接口的 symbol 索引是宽松类型，公共事件仍建议用字符串 + declare module。')
