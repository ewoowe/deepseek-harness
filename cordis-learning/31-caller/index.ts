/**
 * 31 · symbols.caller：代理上的「定义方」context
 *
 * 学什么
 *   1. traceable proxy 把两个上下文分开放：`symbols.caller` 是定义方，
 *      `tracker.property`（服务这里是 `ctx`）是使用方。
 *   2. 没有影子时两者相等；进入服务内部后 `this[symbols.caller]` 仍是定义方，
 *      `this.ctx` 变成使用方（30 课从「影子的产生」看过，这里从「代理的属性」看）。
 *   3. `caller` 与 `ctx` 都是只读：`Reflect.set(svc, symbols.caller, x)` 返回 false。
 *   4. 框架里靠它取「谁定义的」：`ctx.logger()` 用 `caller.fiber` 决定 logger 名字。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/31-caller/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    report: Report
  }
}

/** 报告当前「定义方 / 使用方」是谁。 */
class Report extends Service {
  constructor(ctx: Context) {
    super(ctx, 'report')
  }

  /** @returns 定义方与使用方的 fiber 名。 */
  where() {
    const caller: any = (this as any)[symbols.caller]
    return {
      caller: caller?.fiber?.name ?? '(none)',
      useContext: this.ctx.fiber?.name ?? '(none)',
      same: caller === this.ctx,
    }
  }
}

const ctx = new Context()
await ctx.plugin({ name: 'report-plugin', apply(c: Context) { new Report(c) } })

// ─────────────────────────────────────────────────────────────
// 1. 同样一次调用，两个视角
// ─────────────────────────────────────────────────────────────
section('1. 定义方 vs 使用方')
const fromRoot = ctx.report.where()
console.log(`  root 里调用      : caller=${fromRoot.caller}  this.ctx=${fromRoot.useContext}  same=${fromRoot.same}`)
// 方法体里 this 是影子：caller 是「写这次调用的地方」(root)，this.ctx 是它的影子副本，
// 所以两个对象不相等、但 fiber 名相同。影子为什么要拆开？见 30 课的 getter 例子。
const rawLogger: any = ctx.logger
console.log(`  无影子的情况(logger 代理): caller === ctx ? ${rawLogger[symbols.caller] === rawLogger.ctx}`)

const consumer = {
  name: 'consumer',
  // 服务由别的 fiber 提供，读它必须声明 inject（否则报 cannot get property）
  inject: ['report'],
  apply(c: Context) {
    const seen = c.report.where()
    console.log(`  consumer 里调用  : caller=${seen.caller}  this.ctx=${seen.useContext}  same=${seen.same}`)
  },
}
await ctx.plugin(consumer)

// ─────────────────────────────────────────────────────────────
// 2. caller / ctx 都是只读
// ─────────────────────────────────────────────────────────────
section('2. 写入被拒绝')
const svc: any = ctx.report
console.log(`  Reflect.set(svc, symbols.caller, 1) : ${Reflect.set(svc, symbols.caller, 1)}`)
console.log(`  Reflect.set(svc, 'ctx', ctx)        : ${Reflect.set(svc, 'ctx', ctx)}`)
console.log(`  读 symbols.caller 仍是对象          : ${typeof svc[symbols.caller]}`)

// ─────────────────────────────────────────────────────────────
// 3. 框架怎么用它：logger 的名字来源
// ─────────────────────────────────────────────────────────────
section('3. 框架里的 caller（logger 取名字）')
console.log(`  root 上 ctx.logger().name          : ${ctx.logger().name}`)
await ctx.plugin({ name: 'my-plugin', apply(c: Context) { console.log(`  my-plugin 里 ctx.logger().name     : ${c.logger().name}`) } })

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · `symbols.caller` 是「这段代码是谁写的」，`ctx` 是「这次调用是谁发的」。
// · 无影子二者相同；进入服务内部后才分离（`createTraceable` 里 defSite/useSite）。
// · 只读是刻意的：它描述调用栈，不是可写状态。
console.log('\n  · 源码：utils.ts:179 `if (prop === symbols.caller) return defSite`')
