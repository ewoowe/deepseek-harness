/**
 * 06 · 依赖变化时会发生什么（硬依赖 vs 运行时注入）
 *
 * 学什么
 *   这是 Cordis 最容易误解的一处，也是 dsh 里出现最多写法分歧的地方。
 *
 *   写法一：插件上声明 `inject`
 *     · 这是**硬依赖**。少一个服务，整个插件就不加载，停在 pending。
 *     · 服务被替换或撤销时，整个 fiber 重新加载（apply 再跑一次）。
 *
 *   写法二：在 apply 内部调用 `ctx.inject(deps, cb)`
 *     · 这是**可选贡献**。它其实等价于 `ctx.plugin({ inject: deps, apply: cb })`，
 *       会额外创建一个**子 fiber**。
 *     · 服务缺失时，父插件照常加载，只有这个子 fiber 在等。
 *     · 服务变化时，只有子 fiber 重建，父插件不动。
 *
 *   结论：「我这个插件离开 X 就活不了吗？」是就写声明式 inject；
 *         「X 出现时顺便做点事」就写 ctx.inject。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/06-inject-reactivity/index.ts
 */
import { Context, type Fiber } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    store: { read(): string }
  }
}

const ctx = new Context()

let hardRuns = 0
let softRuns = 0
let softParentFiber: Fiber | null = null
let nestedFiber: Fiber | null = null

// 用函数读取，避免 TS 把「回调里才发生的赋值」当成不存在而收窄成 null。
const currentParent = (): Fiber | null => softParentFiber
const currentNested = (): Fiber | null => nestedFiber

// ─────────────────────────────────────────────────────────────
// 1. 两个消费者
// ─────────────────────────────────────────────────────────────

// 硬依赖：服务不存在 = 插件不加载。
const hardFiber = ctx.plugin({
  name: 'hard-consumer',
  inject: ['store'],
  apply() {
    hardRuns += 1
    console.log(`  [hard] apply 第 ${hardRuns} 次`)
  },
})

// 软依赖：父插件与 store 无关，子 fiber 才依赖它。
const softFiber = ctx.plugin({
  name: 'soft-parent',
  apply(c: Context) {
    softParentFiber = c.fiber
    console.log('  [soft] 父插件激活（不需要 store）')

    // 返回值是子 fiber，它有自己的 uid。
    nestedFiber = c.inject(['store'], (inner) => {
      softRuns += 1
      console.log(`  [soft] 子 fiber 第 ${softRuns} 次激活，读到 ${inner.store.read()}`)
    })
  },
})

await softFiber
await tick()

section('1. 还没有 store 时')
console.log(`  hard：${stateLabel(hardFiber.state)}`)
console.log(`  soft 父：${stateLabel(softFiber.state)}`)
console.log(`  soft 子：${stateLabel(currentNested()?.state)}`)
console.log(`  父 fiber uid=${String(currentParent()?.uid)}，子 fiber uid=${String(currentNested()?.uid)}（不是同一个）`)

// ─────────────────────────────────────────────────────────────
// 2. 提供服务：两个都起来了
// ─────────────────────────────────────────────────────────────
section('2. 提供 store 之后')
let release = ctx.provide('store', { read: () => '第一代 store' })
await tick()
console.log(`  hard：${stateLabel(hardFiber.state)}，apply 次数 ${hardRuns}`)
console.log(`  soft 子：${stateLabel(currentNested()?.state ?? 0)}，apply 次数 ${softRuns}`)

// ─────────────────────────────────────────────────────────────
// 3. 替换服务：两个都会重跑
// ─────────────────────────────────────────────────────────────
// 「替换」在 Cordis 里就是「撤销旧实现 + 提供新实现」。
// 注意 hard 的 apply 次数会 +1：硬依赖变化 = 整个插件重载。
section('3. 替换 store')
release()
release = ctx.provide('store', { read: () => '第二代 store' })
await tick()
console.log(`  hard：${stateLabel(hardFiber.state)}，apply 次数 ${hardRuns}`)
console.log(`  soft 子：${stateLabel(currentNested()?.state ?? 0)}，apply 次数 ${softRuns}`)
console.log(`  soft 父：${stateLabel(softFiber.state)}（自始至终没有重建）`)

// ─────────────────────────────────────────────────────────────
// 4. 撤销服务：硬依赖退回 pending，软依赖的父插件不受影响
// ─────────────────────────────────────────────────────────────
section('4. 撤销 store')
release()
await tick()
console.log(`  hard：${stateLabel(hardFiber.state)}`)
console.log(`  soft 父：${stateLabel(softFiber.state)}`)
console.log(`  soft 子：${stateLabel(currentNested()?.state ?? 0)}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 判断标准只有一句：缺少这个服务时，插件还应该存在吗？
// · 硬依赖会让「一个服务换实现」引发整棵插件重载，这是设计意图，不是副作用。
// · ctx.inject 的子 fiber 与父 fiber 共享上下文链，但生命周期独立。
// · dsh 的 plugin-graph 插件就是靠遍历「entry 名下所有 fiber」才发现这类嵌套依赖的。
