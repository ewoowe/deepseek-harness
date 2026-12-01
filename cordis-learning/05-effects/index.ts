/**
 * 05 · effect：把资源绑定到 fiber 的生命周期
 *
 * 学什么
 *   1. `ctx.effect(主体, label)` 是 Cordis 的统一清理机制：
 *      主体现在执行，它**返回的函数**在 fiber 卸载时执行。
 *   2. 一个插件可以注册多个 effect。**同类型的 effect 之间是逆序**（后申请的先释放）；
 *      异步 effect 的清理会被框架 await，可能排在同步清理之后 —— 所以不要依赖
 *      跨类型的精确先后，只依赖「同一批之间逆序」。
 *   3. effect 返回的 disposer 也可以手动调用，用于「提前释放」。
 *   4. 异步 effect 同样支持：主体可以是 async，返回的清理函数也可以是 async。
 *   5. fiber 卸载后再注册 effect 会抛 `INACTIVE_EFFECT`。
 *
 * 为什么必须用它
 *   插件随时可能被卸载（配置变更、依赖消失、热更新）。手动在卸载路径里逐个
 *   释放资源一定会漏；把「释放动作」交给 effect 注册，是唯一不会漏的写法。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/05-effects/index.ts
 */
import { Context } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

const ctx = new Context()

// 留一个引用，用于演示「卸载之后再注册」。
//
// 为什么用函数读取，而不是直接读变量：TypeScript 的控制流分析看不到回调里的赋值，
// 直接读 `pluginCtx` 会把它收窄成 null，条件分支里甚至会变成 never。
// 这不是 Cordis 的问题，是 TS 对闭包赋值的已知限制。
let pluginCtx: Context | null = null
const currentCtx = (): Context | null => pluginCtx

const plugin = {
  name: 'resourced',

  apply(c: Context) {
    pluginCtx = c

    // ── 资源 A ───────────────────────────────────────────
    // 主体是一个函数：它在这里被立即调用，返回值作为清理函数。
    c.effect(() => {
      console.log('  [A] 申请资源')
      return () => {
        console.log('  [A] 释放资源')
      }
    }, '资源 A')

    // ── 资源 B ───────────────────────────────────────────
    // 第二个 effect。卸载时 B 会先于 A 清理（LIFO）。
    c.effect(() => {
      console.log('  [B] 申请资源')
      return () => {
        console.log('  [B] 释放资源')
      }
    }, '资源 B')

    // ── 资源 C：手动提前释放 ──────────────────────────────
    // effect 的返回值既是 disposer（可调用），也是 thenable（可 await）。
    const releaseC = c.effect(() => {
      console.log('  [C] 申请资源')
      return () => {
        console.log('  [C] 释放资源（手动提前）')
      }
    }, '资源 C')
    void releaseC()

    // ── 资源 D：异步申请 / 异步释放 ───────────────────────
    c.effect(async () => {
      console.log('  [D] 异步申请资源…')
      await tick(5)
      return async () => {
        console.log('  [D] 异步释放资源…')
        await tick(5)
        console.log('  [D] 异步释放完成')
      }
    }, '资源 D')
  },
}

section('1. 加载插件')
const fiber = ctx.plugin(plugin)
await fiber
console.log(`加载完成：${stateLabel(fiber.state)}`)

section('2. 卸载插件')
fiber.dispose()
await tick(20) // 异步清理需要一点时间
console.log(`卸载完成：${stateLabel(fiber.state)}`)

section('3. 卸载之后再注册 effect')
try {
  currentCtx()?.effect(() => () => {}, '太晚了')
} catch (error) {
  console.log(`被拒绝：${(error as Error).message}`)
}

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · effect 的 label 会出现在诊断信息（getEffects）里，建议写成「做了什么事」。
// · 清理顺序是 LIFO：后申请的资源可能依赖先申请的，逆序释放才安全。
// · 定时器、socket、文件句柄、DOM 监听、register 的返回值，都应该走 effect。
// · 不要用 try/finally 手工管理：插件体没有「退出函数」这个时机。
