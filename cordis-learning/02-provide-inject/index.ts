/**
 * 02 · 服务的提供与注入
 *
 * 学什么
 *   1. 服务就是一个「挂在 ctx 上的名字」，由某个 fiber 提供（provide）。
 *   2. 插件用 `inject` 声明自己要哪些服务；缺一个就**不激活**，停在 pending。
 *   3. 服务出现时，等待中的 fiber 会自动被唤醒；服务消失时，它会退回 pending。
 *   4. 激活是异步的，所以「provide 之后立刻看状态」看到的是 loading，不是 active。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/02-provide-inject/index.ts
 */
import { Context } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

// 让 TypeScript 认识 ctx.greeter。
// 真实的 dsh 插件都靠这种「模块扩充」给 Context 补上服务类型，
// 这样 `ctx.greeter` 才有类型提示、拼错名字会报错。
declare module '../cordis.ts' {
  interface Context {
    greeter: { greet(who: string): string }
  }
}

const ctx = new Context()

// ─────────────────────────────────────────────────────────────
// 1. 先加载消费者：它声明依赖 greeter，但此时还没有人提供
// ─────────────────────────────────────────────────────────────
const consumer = {
  name: 'consumer',

  // 依赖声明。数组形式表示「这些服务都必须存在」，也可以写成
  // { greeter: config } 的对象形式来同时携带服务级的拦截配置（见 10）。
  inject: ['greeter'],

  apply(c: Context) {
    // 注意：能执行到这里，就说明 greeter 一定已经就绪了。
    // 这是 Cordis 最有用的保证 —— 插件体内不需要再写「服务是否可用」的判断。
    console.log(`[consumer] 激活，读到服务返回：${c.greeter.greet('世界')}`)
  },
}

const consumerFiber = ctx.plugin(consumer)

section('1. 依赖缺失')
console.log(`consumer 状态：${stateLabel(consumerFiber.state)}`)
console.log(`ctx.get('greeter')：${String(ctx.get('greeter'))}`)
// 注意这里用的是 ctx.get()，不是 ctx.greeter：
// 后者在无提供者时会抛错，前者只返回 undefined，适合「探测」场景。

// ─────────────────────────────────────────────────────────────
// 2. 提供服务
// ─────────────────────────────────────────────────────────────
// ctx.provide 返回一个 disposer，调用它就等于「撤销这个服务」。
const release = ctx.provide('greeter', {
  greet: (who: string) => `你好，${who}`,
})

section('2. 提供服务之后')
console.log(`consumer 状态：${stateLabel(consumerFiber.state)}`)
// 仍然是 loading：provide 只是把服务放进去了，唤醒是在微任务里完成的。
console.log(`ctx.get('greeter')：${ctx.get('greeter')?.greet('世界') ?? 'undefined'}`)

await consumerFiber
console.log(`await consumerFiber 之后：${stateLabel(consumerFiber.state)}`)

// ─────────────────────────────────────────────────────────────
// 3. 撤销服务
// ─────────────────────────────────────────────────────────────
release()
await tick()

section('3. 撤销服务之后')
console.log(`consumer 状态：${stateLabel(consumerFiber.state)}`)
console.log(`ctx.get('greeter')：${String(ctx.get('greeter'))}`)
// 依赖消失 → 消费者退回 pending，而不是保持激活却拿着一个失效的服务。
// 这就是「依赖驱动」：组合变了，插件的存活状态跟着变。

// ─────────────────────────────────────────────────────────────
// 4. 再提供一次，它会自己回来
// ─────────────────────────────────────────────────────────────
ctx.provide('greeter', { greet: (who: string) => `${who}，我又回来了` })
await tick()
section('4. 重新提供')
console.log(`consumer 状态：${stateLabel(consumerFiber.state)}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · inject 是「硬依赖」：少一个就不加载，等待而不是报错。
// · ctx.get(name) 探测服务；ctx.name 获取服务（缺失即抛错）。
// · provide 的 disposer 与提供者的 fiber 绑定：卸载插件 = 撤销服务 = 依赖者退出。
// · 想让插件「没有这个服务也能活」，用 06 讲的 ctx.inject(deps, cb)。
