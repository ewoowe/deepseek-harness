/**
 * 08 · 嵌套插件与父子 fiber
 *
 * 学什么
 *   1. 插件里可以再 `ctx.plugin(...)`，形成一棵 fiber 树。
 *   2. 子上下文**继承**父上下文的服务视图：父提供的服务，子能直接看到。
 *   3. 父 fiber 卸载时，子 fiber 级联卸载（包括它们的 effect）。
 *   4. 反过来不成立：单独卸载子 fiber，父插件继续存活。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/08-nested-plugins/index.ts
 */
import { Context, Service, type Fiber } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    counter: Counter
  }
}

/** 父插件提供的计数服务，用来证明子插件能看到父级的服务。 */
class Counter extends Service {
  private value = 0

  constructor(ctx: Context) {
    super(ctx, 'counter')
  }

  next(): number {
    this.value += 1
    return this.value
  }
}

const ctx = new Context()

let childFiber: Fiber | null = null
let grandchildFiber: Fiber | null = null

// 用函数读取，避免 TS 把「回调里才发生的赋值」当成不存在而收窄成 null。
const currentChild = (): Fiber | null => childFiber
const currentGrandchild = (): Fiber | null => grandchildFiber

// ─────────────────────────────────────────────────────────────
// 父插件：提供一个服务，并再加载两个插件
// ─────────────────────────────────────────────────────────────
const parent = ctx.plugin({
  name: 'parent',
  apply(c: Context) {
    c.effect(() => {
      console.log('  [parent] 申请资源')
      return () => { console.log('  [parent] 释放资源') }
    }, 'parent 的资源')

    // 父插件自己提供一个服务
    c.plugin(Counter)

    // 子插件：它能直接读到 counter，因为它继承了父上下文
    childFiber = c.plugin({
      name: 'child',
      inject: ['counter'],
      apply(childCtx: Context) {
        console.log(`  [child] 激活，counter.next() = ${childCtx.counter.next()}`)

        childCtx.effect(() => {
          console.log('  [child] 申请资源')
          return () => { console.log('  [child] 释放资源') }
        }, 'child 的资源')

        // 孙插件：再嵌一层，同样能看见 counter
        grandchildFiber = childCtx.plugin({
          name: 'grandchild',
          inject: ['counter'],
          apply(grandCtx: Context) {
            console.log(`  [grandchild] 激活，counter.next() = ${grandCtx.counter.next()}`)
          },
        })
      },
    })
  },
})

await parent
await tick()

section('1. 三层都起来了')
console.log(`  parent     uid=${String(parent.uid)}  ${stateLabel(parent.state)}`)
console.log(`  child      uid=${String(currentChild()?.uid)}  ${stateLabel(currentChild()?.state ?? 0)}`)
console.log(`  grandchild uid=${String(currentGrandchild()?.uid)}  ${stateLabel(currentGrandchild()?.state ?? 0)}`)
console.log('  三个 uid 各不相同 → 三层是三个独立 fiber，不是同一个。')

// ─────────────────────────────────────────────────────────────
// 2. 单独卸载子插件
// ─────────────────────────────────────────────────────────────
section('2. 单独卸载 child')
currentChild()?.dispose()
await tick()
console.log(`  parent     ${stateLabel(parent.state)}  ← 不受影响`)
console.log(`  child      ${stateLabel(currentChild()?.state ?? 0)}`)
console.log(`  grandchild ${stateLabel(currentGrandchild()?.state ?? 0)}  ← 跟着 child 一起走`)

// ─────────────────────────────────────────────────────────────
// 3. 卸载父插件：整棵子树级联释放
// ─────────────────────────────────────────────────────────────
section('3. 卸载 parent')
parent.dispose()
await tick()
console.log(`  parent ${stateLabel(parent.state)}`)
console.log('  清理日志应当先出现 parent 的 effect，再没有别的残留。')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · fiber 树就是「上下文继承 + 生命周期级联」，没有额外的父子管理 API。
// · 子插件看到的是父级**当时**的服务视图；父级服务消失时，子插件按 06 的规则重载。
// · 卸载永远是「从叶子到根」安全：先释放依赖者，再释放被依赖者。
