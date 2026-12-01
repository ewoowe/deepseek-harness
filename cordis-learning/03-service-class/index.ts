/**
 * 03 · 用 Service 基类定义服务
 *
 * 学什么
 *   1. `ctx.provide(name, value)` 适合提供「一个值」；要提供「一个有方法、有状态的对象」时，
 *      更推荐继承 `Service`。
 *   2. `super(ctx, name)` 这一步本身就完成了服务注册 —— 构造完成即可被注入。
 *   3. 服务的生命周期绑定在**提供它的 fiber** 上：fiber 卸载，服务自动撤销，
 *      所有依赖它的插件随之退回 pending。
 *   4. 服务是单实例的：多个消费者读到的是同一个对象（示例用计数器证明）。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/03-service-class/index.ts
 */
import { Context, Service } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

// 给 Context 补上服务类型，这样消费者里可以写 c.hello 而不是 c.get('hello')
declare module '../cordis.ts' {
  interface Context {
    hello: Hello
  }
}

/**
 * 问候服务。
 *
 * 继承 Service 换来三件事：
 *   · 自动注册 / 自动注销（跟着构造它的 fiber）
 *   · 可以被 isolate 隔离（08）、被 intercept 拦截配置（09）
 *   · 有明确的类型，`ctx.hello` 是强类型的
 */
class Hello extends Service {
  /** 服务内部状态。多个消费者共享这一个实例。 */
  private count = 0

  /**
   * @param ctx - 服务要注册到哪个上下文。由 Cordis 在加载插件时传入。
   */
  constructor(ctx: Context) {
    // 关键一行：注册名为 'hello' 的服务。
    // 此刻起，任何 inject: ['hello'] 的 fiber 都可以被唤醒了。
    super(ctx, 'hello')
  }

  /**
   * 提供服务方法。
   * @param who - 被问候的人。
   * @returns 带调用次数的问候语。
   */
  greet(who: string): string {
    this.count += 1
    return `你好，${who}（第 ${this.count} 次问候）`
  }
}

const ctx = new Context()

// ─────────────────────────────────────────────────────────────
// 1. 提供者
// ─────────────────────────────────────────────────────────────
const providerFiber = ctx.plugin(Hello)
await providerFiber
section('1. 提供者就绪')
console.log(`提供者 fiber：${stateLabel(providerFiber.state)}`)
console.log(`ctx.get('hello') 是个 Hello 实例：${ctx.get('hello') instanceof Hello}`)

// ─────────────────────────────────────────────────────────────
// 2. 两个消费者共享同一个实例
// ─────────────────────────────────────────────────────────────
// 第一个消费者连续调两次，第二个再调一次；
// 如果计数是 3，说明两个人拿到的是同一个对象，而不是各拿一份拷贝。
const consumerA = {
  name: 'consumer-a',
  inject: ['hello'],
  apply(c: Context) {
    console.log(`[A] ${c.hello.greet('小明')}`)
    console.log(`[A] ${c.hello.greet('小红')}`)
  },
}

const consumerB = {
  name: 'consumer-b',
  inject: ['hello'],
  apply(c: Context) {
    console.log(`[B] ${c.hello.greet('小刚')}`)
  },
}

await ctx.plugin(consumerA)
await ctx.plugin(consumerB)

// ─────────────────────────────────────────────────────────────
// 3. 卸载提供者 = 撤销服务
// ─────────────────────────────────────────────────────────────
section('3. 卸载提供者')
providerFiber.dispose()
await tick()

console.log(`提供者 fiber：${stateLabel(providerFiber.state)}`)
console.log(`ctx.get('hello')：${String(ctx.get('hello'))}`)
// 服务已消失。如果此时有消费者还活着，它会被退回 pending（02 演示过）。

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · Service 的注册发生在构造函数里，所以「构造成功」等于「服务已可用」。
// · 服务属于 fiber，不属于模块：同一个 Service 类被加载两次，就是两个独立实例、两个 uid。
// · 不要把需要清理的东西写在构造函数里 —— 用 ctx.effect（见 05）。
