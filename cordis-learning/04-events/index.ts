/**
 * 04 · 事件总线
 *
 * 学什么
 *   1. `ctx.on(name, fn)` 注册监听器，`ctx.emit(name, ...args)` 触发。
 *   2. 监听器由**当前 fiber** 持有：fiber 卸载，监听器自动移除。
 *   3. 同一个 `ctx.on` 返回值是 disposer，可以提前手动摘掉。
 *   4. Cordis 有五种派发方式，语义各不相同：emit / parallel / serial / bail / waterfall。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/04-events/index.ts
 */
import { Context } from '../cordis.ts'
import { section, tick } from '../lib.ts'

// 自定义事件要给 Events 接口补类型，否则 ctx.on('demo/notice', ...) 通不过类型检查。
// dsh 自己的包也是这么补的（在各自的 index.ts 里 declare module './context.ts'）。
declare module '../cordis.ts' {
  interface Events {
    /** 普通通知，无返回值。 */
    'demo/notice': (n: number) => void
    /** 投票：监听器返回非 false 即视为「已决定」。 */
    'demo/vote': (n: number) => void | boolean
    /** 异步任务。 */
    'demo/async': (n: number) => void | Promise<void>
    /** 文本变换：最后一个参数是 next，用于串联下一个监听器。 */
    'demo/transform': (text: string, next: () => string) => string
  }
}

const ctx = new Context()

// ─────────────────────────────────────────────────────────────
// 1. emit：同步派发，忽略返回值
// ─────────────────────────────────────────────────────────────
section('1. emit')
const offA = ctx.on('demo/notice', (n) => {
  console.log(`[A] 收到 ${n}`)
})
ctx.on('demo/notice', (n) => {
  console.log(`[B] 收到 ${n}`)
})

ctx.emit('demo/notice', 1)
// 监听器按注册顺序同步执行，全部执行完 emit 才返回。

// ─────────────────────────────────────────────────────────────
// 2. 手动注销
// ─────────────────────────────────────────────────────────────
section('2. 注销监听器')
offA() // 摘掉 A（返回值就是 disposer）
ctx.emit('demo/notice', 2) // 只剩 B

// ─────────────────────────────────────────────────────────────
// 3. once：只触发一次
// ─────────────────────────────────────────────────────────────
section('3. once')
ctx.once('demo/notice', (n) => {
  console.log(`[once] 只会看到 ${n} 这一次`)
})
ctx.emit('demo/notice', 3)
ctx.emit('demo/notice', 4) // once 的监听器已经自己摘掉了

// ─────────────────────────────────────────────────────────────
// 4. bail：同步短路，第一个「非 false 返回值」胜出
// ─────────────────────────────────────────────────────────────
section('4. bail')
ctx.on('demo/vote', () => {
  console.log('  [vote] 监听器 1：我不表态（返回 undefined）')
  return undefined
})
ctx.on('demo/vote', () => {
  console.log('  [vote] 监听器 2：我同意（返回 true）')
  return true
})
ctx.on('demo/vote', () => {
  console.log('  [vote] 监听器 3：不该被执行到这里')
  return false
})

const verdict = ctx.bail('demo/vote', 1)
console.log(`bail 的返回值：${String(verdict)}`)
// 返回值判定规则见 isBailed()：非 null / false / undefined 都算「定了」。

// ─────────────────────────────────────────────────────────────
// 5. serial：依次 await，遇到非 false 返回值停止
// ─────────────────────────────────────────────────────────────
// 下面两个监听器在 serial 与 parallel 两节里共用，方便对比两种时序。
section('5. serial')
ctx.on('demo/async', async (n) => {
  await tick(5)
  console.log(`  [async] 慢监听器完成（${n}）`)
})
ctx.on('demo/async', async () => {
  console.log('  [async] 第二个监听器')
})
await ctx.serial('demo/async', 1)
// 输出顺序是「慢的完成」→「第二个」：serial 会等前一个 await 完再进下一个。

// parallel：同时跑、等全部结束。如果某个抛错，会汇总成 AggregateError。
section('5b. parallel')
await ctx.parallel('demo/async', 2)
// 输出顺序变成「第二个」→「慢的完成」：parallel 同时启动、只等全部结束。

// ─────────────────────────────────────────────────────────────
// 6. waterfall：把监听器串成中间件
// ─────────────────────────────────────────────────────────────
section('6. waterfall')
// 监听器依次包裹：自己先做事，再调 next() 交给下一个，最后一个 next 是调用方给的「内层实现」。
ctx.on('demo/transform', (text, next) => `【${next()}】`)
ctx.on('demo/transform', (text, next) => `${next()}！`)

const transformed = ctx.waterfall('demo/transform', '原始文本', () => '内核')
// 执行顺序：外层的「【」先包上 → 第二层加「！」→ 最后才是 next() 返回的「内核」
// 所以结果是「【内核！】」。
console.log(`waterfall 结果：${transformed}`)

// 不调用 next() 就等于「否决」：链条从它往下断掉，调用方给的「内核」不会执行。
// 但注意 —— 外层的包装仍然生效，所以结果仍是「【被拦截！】」而不是「被拦截」。
ctx.on('demo/transform', (text, next) => '被拦截') // 最后注册 = 最内层
const vetoed = ctx.waterfall('demo/transform', '原始文本', () => '内核')
console.log(`被拦截时：${vetoed}`)

// ─────────────────────────────────────────────────────────────
// 7. 监听器跟着 fiber 走
// ─────────────────────────────────────────────────────────────
section('7. 与 fiber 同生共死')
const heard: number[] = []

const listenerPlugin = {
  name: 'listener',
  apply(c: Context) {
    // 这个监听器属于 listener 插件的 fiber
    c.on('demo/notice', (n) => { heard.push(n) })
  },
}

const listenerFiber = ctx.plugin(listenerPlugin)
await listenerFiber
ctx.emit('demo/notice', 10)
console.log(`插件存活时收到：${JSON.stringify(heard)}`)

listenerFiber.dispose()
await tick()
ctx.emit('demo/notice', 11)
console.log(`插件卸载后收到：${JSON.stringify(heard)}（不再增长）`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · on/once 的监听器永远归属于注册时的 fiber，不需要手写 removeListener。
// · 需要「谁先响应谁决定」用 bail；需要「全部跑完」用 parallel；
//   需要「按顺序 await」用 serial；需要「层层包裹」用 waterfall。
// · 自定义事件记得 declare module 扩充 Events，否则失去类型检查。
