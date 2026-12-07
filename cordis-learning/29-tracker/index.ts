/**
 * 29 · symbols.tracker：追踪代理的绑定信息
 *
 * 学什么
 *   1. 服务被 `ctx` 读出来时会被包成 traceable proxy，判定依据只有一条：
 *      对象自己身上有没有 `symbols.tracker`（`utils.ts:126`）。
 *   2. tracker 三个字段：`property`（哪个属性被换成调用方 ctx）、`associate`
 *      （服务名，用于命名空间属性重定向）、`noShadow`（方法调用不建影子）。
 *   3. `svc[symbols.original]` 拿原始对象；每次读取都是**新** proxy。
 *   4. `noShadow` 决定方法里的 `this` 是代理本身、还是影子对象。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/29-tracker/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section, stateLabel } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    meter: Meter
  }
}

/** 一个最普通的服务：只要带 tracker，读出来就会被包装。 */
class Meter extends Service {
  constructor(ctx: Context) {
    super(ctx, 'meter')
  }

  /** 脉冲。 */
  tick(): number {
    return 1
  }
}

const ctx = new Context()
const fiber = ctx.plugin(Meter)
await fiber

// ─────────────────────────────────────────────────────────────
// 1. tracker 里有什么
// ─────────────────────────────────────────────────────────────
section('1. tracker 里有什么')
const svc: any = ctx.meter
const raw: any = svc[symbols.original]
console.log(`提供者 fiber                 : ${stateLabel(fiber.state)}`)
console.log(`ctx.meter === 原始对象       : ${svc === raw}`)
console.log(`ctx.meter[symbols.original] 是原始对象 : ${svc[symbols.original] === raw}`)
console.log(`tracker                      : ${JSON.stringify(svc[symbols.tracker])}`)
console.log(`每次读取都是新代理           : ${ctx.meter !== ctx.meter}`)
console.log(`原始对象上没有 tracker 的包装: ${typeof raw.tick === 'function'}`)

// ─────────────────────────────────────────────────────────────
// 2. noShadow 决定方法里的 this
// ─────────────────────────────────────────────────────────────
// 手工造两个带 tracker 的对象，用 `ctx.reflect.trace` 包装（和读服务走同一条路径）。
section('2. noShadow 决定方法里的 this')

/**
 * @param noShadow - 是否跳过影子方法绑定。
 */
function probe(noShadow: boolean): void {
  let traced: any
  const obj: any = {
    ctx,
    whoAmI() {
      return {
        thisIsTraced: this === traced,
        thisIsRaw: this === obj,
        ctxIsShadow: Object.hasOwn(this.ctx, symbols.shadow),
      }
    },
  }
  Object.defineProperty(obj, symbols.tracker, {
    value: noShadow ? { property: 'ctx', noShadow: true } : { property: 'ctx' },
  })
  traced = ctx.reflect.trace(obj)
  const result = traced.whoAmI()
  console.log(`  noShadow=${String(noShadow).padEnd(5)} this 是代理=${String(result.thisIsTraced).padEnd(5)}`
    + ` this 是原始=${String(result.thisIsRaw).padEnd(5)} this.ctx 是影子=${result.ctxIsShadow}`)
}

probe(true)
probe(false)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · generator 之外的一切「服务被读取时的行为」都由 tracker 决定。
// · `noShadow: true` 是给基础设施服务（logger/reflect 等）用的省开销路径。
// · tracker 是普通对象，`associate` 与 `property` 都参与命名空间属性重定向（见 33）。
console.log('\n  · 判定入口：utils.ts 的 getTraceable()')
