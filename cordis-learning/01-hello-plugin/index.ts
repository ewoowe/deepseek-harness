/**
 * 01 · 最小插件与 Fiber
 *
 * 学什么
 *   1. Cordis 的入口是 `Context`，它既是依赖容器也是事件总线。
 *   2. 插件就是「能被 ctx.plugin() 加载的东西」，有三种形状（对象 / 函数 / 类）。
 *   3. 每次加载产生一个 **fiber**（纤程）。真正的生命周期单位是 fiber，不是插件对象：
 *      同一个插件可以被加载多次，每次都是一个独立 fiber。
 *   4. 加载是**异步**的：`plugin()` 返回时还在 loading，`apply` 在微任务里才执行。
 *
 * 运行（在仓库根目录）
 *   node --import tsx/esm cordis-learning/01-hello-plugin/index.ts
 */
import { Context } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

// ─────────────────────────────────────────────────────────────
// 1. 根上下文
// ─────────────────────────────────────────────────────────────
// 整个组合的根。它一创建就已经激活，不需要（也不能）被 plugin() 加载。
const ctx = new Context()

section('1. 根上下文')
console.log(`根 fiber：uid=${String(ctx.fiber.uid)} 状态=${stateLabel(ctx.fiber.state)}`)
// uid 固定为 0：根 fiber 是唯一的特殊 fiber，没有对应的 Loader 条目。

// ─────────────────────────────────────────────────────────────
// 2. 对象插件（推荐写法）
// ─────────────────────────────────────────────────────────────
// 对象的三个字段都有意义：
//   name  —— 显示名，出现在日志、fiber.name 和错误栈里
//   apply —— 插件主体，ctx.plugin() 时被调用
//   inject（本示例未用）—— 声明依赖，见 02
const greeter = {
  name: 'greeter',

  // 第一个参数是「这个插件自己的上下文」，第二个是传给 ctx.plugin 的配置。
  apply(pluginCtx: Context, config: { text: string }) {
    // pluginCtx 的原型链指向父上下文：父级能看见的服务，这里都能看见；
    // 但这里 provide 出来的服务只属于当前 fiber，fiber 卸载时自动撤销。
    console.log(`[greeter] apply 执行：text=${config.text}，自己的 fiber=uid ${String(pluginCtx.fiber.uid)}`)
  },
}

const greeterFiber = ctx.plugin(greeter, { text: '你好，Cordis' })

section('2. 加载是异步的')
console.log(`plugin() 刚返回：${stateLabel(greeterFiber.state)}`)
console.log('注意上面这行：apply 的日志还没出现，说明同步代码里它还没跑。')

// fiber 本身是 thenable：await 它会等到加载完成；加载失败则 reject。
await greeterFiber
console.log(`await fiber 之后：${stateLabel(greeterFiber.state)}`)

// ─────────────────────────────────────────────────────────────
// 3. 函数插件
// ─────────────────────────────────────────────────────────────
// 函数插件等价于 `{ apply: 该函数 }`，好处是短，代价是没地方写 name / inject。
const functionFiber = ctx.plugin(function shout() {
  console.log('[shout] 函数插件也能跑')
})
await functionFiber

// ─────────────────────────────────────────────────────────────
// 4. 同一个插件加载两次 = 两个独立 fiber
// ─────────────────────────────────────────────────────────────
// 插件对象被复用，但每次 ctx.plugin 都创建一个新 fiber，各自有独立 uid。
const second = ctx.plugin(greeter, { text: '第二次加载' })
const third = ctx.plugin(greeter, { text: '第三次加载' })
await Promise.all([second, third])
console.log(`第二次 uid=${String(second.uid)}，第三次 uid=${String(third.uid)}，互不相同`)

// ─────────────────────────────────────────────────────────────
// 5. 卸载
// ─────────────────────────────────────────────────────────────
section('5. 卸载')
greeterFiber.dispose()
// dispose() 同步返回时还没有真正结束，先进入 unloading。
console.log(`dispose() 之后：${stateLabel(greeterFiber.state)}`)

await tick()
console.log(`下一轮事件循环之后：${stateLabel(greeterFiber.state)}`)
console.log('已卸载的 fiber 不能再注册 effect / 监听器，否则抛 INACTIVE_EFFECT。')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 插件是「类定义」，fiber 是「一次加载的实例」。
// · 想知道插件是否真的起来了，await 它的 fiber，不要靠同步判断。
// · 根 fiber 的 uid 是 0；其余 fiber 的 uid 由 registry 递增分配。
