/**
 * 15 · symbols.check：服务的可用性谓词
 *
 * 学什么
 *   1. `ctx.provide(name, value, check)` 的第三个参数是可用性谓词。
 *   2. 谓词返回 `false` 时，依赖该服务的插件**停在 pending**，不是报错。
 *   3. 条件变化后要显式 `ctx.reflect.notify([name])`，fiber 才会重新判定并唤醒。
 *   4. 撤销 provide（调用返回的 disposer）会让消费者退回 pending。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/15-check/index.ts
 */
import { Context } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    gate: { state: string }
  }
}

const ctx = new Context()
let ready = false

// ─────────────────────────────────────────────────────────────
// 1. 带谓词的服务
// ─────────────────────────────────────────────────────────────
section('1. 谓词为 false 时不唤醒消费者')
const release = (ctx as any).provide('gate', { state: 'closed' }, () => ready)

const fiber = ctx.plugin({
  name: 'gate-consumer',
  inject: ['gate'],
  apply(c: Context) {
    console.log(`  消费者激活，读到 gate.state = ${c.gate.state}`)
  },
})

await tick()
console.log(`  ready=false 时 consumer：${stateLabel(fiber.state)}`)

// ─────────────────────────────────────────────────────────────
// 2. 条件就绪后 notify
// ─────────────────────────────────────────────────────────────
section('2. 条件就绪 + notify')
ready = true
ctx.reflect.notify(['gate'])
await tick()
console.log(`  notify 之后 consumer  ：${stateLabel(fiber.state)}`)

// ─────────────────────────────────────────────────────────────
// 3. 撤销服务
// ─────────────────────────────────────────────────────────────
section('3. 撤销 provide')
release()
await tick()
console.log(`  撤销之后 consumer     ：${stateLabel(fiber.state)}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · check 让「服务存在但暂不可用」成为一种合法状态，适合等外部依赖（网络、磁盘、登录）。
// · 谓词在每次判定时执行（`fiber.ts` 的 `_checkImpl`），不要在里做重活。
// · notify 也可以带过滤函数，只让匹配的隔离域重新判定（23 课）。
console.log('\n  · 源码：service.ts:60（注册时传 check）、fiber.ts:625-636（每次判定）')
