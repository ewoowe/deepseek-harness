/**
 * 08 · isolate：同一个服务名的多个隔离作用域
 *
 * 学什么
 *   1. 默认情况下服务名是全局的：同名只能有一个提供者。
 *   2. `ctx.isolate(name)` 创建一个**隔离作用域**：在它下面提供的同名服务，
 *      只对同样处在那个作用域里的插件可见，不会和外界冲突。
 *   3. 不传 label 时，每次 isolate 都生成一个**全新**的隔离标签 → 互不可见。
 *   4. 传入**同一个** label 时，多个上下文共享一个作用域 → 互相可见。
 *
 * 典型用途
 *   同一个插件在不同 agent / 不同会话里各跑一份，彼此不串味（dsh 的 subagent、
 *   多 profile 场景都靠它）。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/08-isolate/index.ts
 */
import { Context, Service } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    speaker: { greet(): string }
  }
}

/** 只是换了个实现，用来区分「你看到的是哪一份」。 */
class Speaker extends Service {
  private readonly label: string

  /**
   * @param ctx - 注册到哪个上下文（因此也决定了注册进哪个隔离域）。
   * @param config - 这个实现的自述。
   */
  constructor(ctx: Context, config: { label: string }) {
    super(ctx, 'speaker')
    this.label = config.label
  }

  greet(): string {
    return `实现「${this.label}」`
  }
}

const ctx = new Context()

// 根作用域的提供者。留住 disposer，后面要用它撤销。
const releaseRoot = ctx.provide('speaker', { greet: () => '实现「根」' })

// ─────────────────────────────────────────────────────────────
// 1. 两个互不相干的隔离域
// ─────────────────────────────────────────────────────────────
// 不传 label：每次调用生成一个新的隔离标签，A 和 B 是两个世界。
const realmA = ctx.isolate('speaker')
const realmB = ctx.isolate('speaker')

realmA.plugin(Speaker, { label: 'A' })
realmB.plugin(Speaker, { label: 'B' })

/** 造一个消费者：它在哪个作用域里加载，就看到哪个实现。 */
function consumer(tag: string) {
  return {
    name: `consumer-${tag}`,
    inject: ['speaker'],
    apply(c: Context) {
      console.log(`  [${tag}] 看到：${c.speaker.greet()}`)
    },
  }
}

realmA.plugin(consumer('A 域'))
realmB.plugin(consumer('B 域'))
ctx.plugin(consumer('根域'))
await tick()

section('1. 三个作用域各看各的')
console.log(`  realmA.get('speaker')：${realmA.get('speaker')?.greet() ?? 'undefined'}`)
console.log(`  realmB.get('speaker')：${realmB.get('speaker')?.greet() ?? 'undefined'}`)
console.log(`  ctx.get('speaker')   ：${ctx.get('speaker')?.greet() ?? 'undefined'}`)

// ─────────────────────────────────────────────────────────────
// 2. 共享 label：两个上下文合成一个作用域
// ─────────────────────────────────────────────────────────────
// 同一个 symbol 当标签 → 两处看到的实现是同一份。
const shared = Symbol('shared-speaker-realm')
const sharedProvider = ctx.isolate('speaker', shared)
const sharedConsumer = ctx.isolate('speaker', shared)

sharedProvider.plugin(Speaker, { label: '共享' })
sharedConsumer.plugin(consumer('共享域'))
await tick()

section('2. 同一个 label 的两个上下文')
console.log('  → 消费者能看到提供者，说明它们进的是同一个隔离域')

// ─────────────────────────────────────────────────────────────
// 3. 撤销根提供者，隔离域不受影响
// ─────────────────────────────────────────────────────────────
// 同一个作用域里同名服务只能有一个提供者 —— 想「替换」必须先撤销再提供，
// 直接 provide 第二次会抛 `service "speaker" has been registered`。
releaseRoot()
await tick()

section('3. 根作用域撤销后')
console.log(`  ctx.get('speaker')   ：${ctx.get('speaker')?.greet() ?? 'undefined'}  ← 根域没了`)
console.log(`  realmA.get('speaker')：${realmA.get('speaker')?.greet() ?? 'undefined'}  ← 隔离域照旧`)
console.log(`  realmB.get('speaker')：${realmB.get('speaker')?.greet() ?? 'undefined'}  ← 隔离域照旧`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · isolate 隔离的是「服务名解析」，不是插件本身；插件仍然属于同一棵 fiber 树。
// · 它让「同一个服务名多份实现」从冲突变成正常现象。
// · 判断是否共享作用域的唯一依据是 label 的**对象同一性**（symbol 相同即同一个域）。
// · 常见错误：忘了传 label，以为同名就共享 —— 实际上每次都是新域。
