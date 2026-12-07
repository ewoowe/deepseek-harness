/**
 * 22 · symbols.isolate：同名服务的多个隔离域
 *
 * 学什么
 *   1. `ctx.isolate(name, label?)` 返回一个子 ctx，在它下面 `name` 解析到**新的域**。
 *   2. 不同域可以各提供一个实现，互不覆盖；`root` 自己仍然没有实现。
 *   3. 传同一个 `label` 的两个域是**同一个域**（共享实现）。
 *   4. 域由一个 Symbol 标识，存在 `ctx[symbols.isolate]` 的 map 里（默认标签登记在 root 上）。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/22-isolate/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section, stateLabel } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    zone: Zone
  }
}

/** 每个域放一个带 tag 的实例。 */
class Zone extends Service {
  tag: string

  constructor(ctx: Context, tag: string) {
    super(ctx, 'zone')
    this.tag = tag
  }

  /** @returns 本域标识。 */
  who(): string {
    return this.tag
  }
}

const root = new Context()
const scopeA = root.isolate('zone')
const scopeB = root.isolate('zone')
new Zone(scopeA, 'A')
new Zone(scopeB, 'B')

// ─────────────────────────────────────────────────────────────
// 1. 同名、不同实例
// ─────────────────────────────────────────────────────────────
section('1. 两个域各有一份')
console.log(`  A 域读 zone            : ${scopeA.zone.who()}`)
console.log(`  B 域读 zone            : ${scopeB.zone.who()}`)
console.log(`  两份实现是同一对象吗   : ${(scopeA.zone as any)[symbols.original] === (scopeB.zone as any)[symbols.original]}`)
console.log(`  域标签（symbol 描述）  : ${String((scopeA as any)[symbols.isolate].zone)} / ${String((scopeB as any)[symbols.isolate].zone)}`)

// ─────────────────────────────────────────────────────────────
// 2. 空域不会回退
// ─────────────────────────────────────────────────────────────
section('2. 空域：依赖停住而不是回退')
const empty = root.isolate('zone')
const fiber = empty.plugin({ name: 'empty-consumer', inject: ['zone'], apply() { console.log('  不该执行') } })
await new Promise<void>((resolve) => { setTimeout(resolve, 5) })
console.log(`  空域里消费者状态       : ${stateLabel(fiber.state)}`)
console.log(`  root 自己是否能看到    : ${String(root.reflect.get('zone', false))}`)

// ─────────────────────────────────────────────────────────────
// 3. 同一个 label = 同一个域
// ─────────────────────────────────────────────────────────────
section('3. 共享 label')
const shared = Symbol('shared-zone')
const s1 = root.isolate('zone', shared)
const s2 = root.isolate('zone', shared)
new Zone(s1, 'shared')
console.log(`  s1 读到               : ${s1.zone.who()}`)
console.log(`  s2 读到（同域）       : ${s2.zone.who()}`)
console.log(`  两者实现相同           : ${(s1.zone as any)[symbols.original] === (s2.zone as any)[symbols.original]}`)

// ─────────────────────────────────────────────────────────────
// 4. 域记在哪里
// ─────────────────────────────────────────────────────────────
section('4. 域标签的存放')
console.log(`  root 上的 isolate map 键 : ${JSON.stringify(Object.keys((root as any)[symbols.isolate]))}`)
console.log('  每个 key 的值是一个 Symbol；provide 时才写入，根 map 作为全局登记表')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · isolate 改「解析到哪个实现」；intercept 改「实现拿到什么配置」（19 课）。
// · 域不会自动回退到外层实现，所以空域里消费者会一直 pending。
console.log('\n  · 源码：context.ts:126-130、reflect.ts:285/333')
