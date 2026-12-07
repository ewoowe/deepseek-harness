/**
 * 19 · symbols.intercept：把配置沿上下文链传下去
 *
 * 学什么
 *   1. `ctx.intercept(name, config)` 返回一个**子 ctx**，不修改父 ctx。
 *   2. 配置存在 `ctx[symbols.intercept]` 这条原型链上：子 ctx 的 map 以父 map 为原型。
 *   3. 只有在这些子 ctx 下启动的插件/服务，才看得到这份配置（读侧见 20 课）。
 *   4. `isolate()` 改变「解析到哪个实现」，`intercept()` 改变「实现拿到什么配置」，两者互不干扰。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/19-intercept/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    printer: Printer
  }
}

/** 拦截配置形状。 */
interface PrinterIntercept {
  prefix?: string
}

/** 打印自己当前生效的配置。 */
class Printer extends Service<PrinterIntercept> {
  constructor(ctx: Context) {
    super(ctx, 'printer')
  }

  /** @returns 当前配置里的 prefix。 */
  prefix(): string {
    return this[Service.resolveIntercept]().prefix ?? '(none)'
  }
}

const ctx = new Context()
await ctx.plugin({ name: 'printer-plugin', apply(c: Context) { new Printer(c) } })

// ─────────────────────────────────────────────────────────────
// 1. 父 ctx 不受影响
// ─────────────────────────────────────────────────────────────
section('1. intercept 返回子 ctx')
const child = ctx.intercept('printer', { prefix: 'child> ' })
console.log(`  root 读        : ${ctx.printer.prefix()}`)
console.log(`  child 读       : ${child.printer.prefix()}`)
console.log(`  child !== root : ${child !== ctx}`)

// ─────────────────────────────────────────────────────────────
// 2. 配置存在原型链上
// ─────────────────────────────────────────────────────────────
section('2. 配置的组织方式')
const rootMap: any = ctx[symbols.intercept]
const childMap: any = child[symbols.intercept]
console.log(`  child map 的原型是 root map : ${Object.getPrototypeOf(childMap) === rootMap}`)
console.log(`  root map 里有什么           : ${JSON.stringify(Object.keys(rootMap))}`)
console.log(`  child map 里有什么          : ${JSON.stringify(Object.keys(childMap))}`)

// ─────────────────────────────────────────────────────────────
// 3. 只有子 ctx 下的插件看得到
// ─────────────────────────────────────────────────────────────
section('3. 作用范围')
await child.plugin({
  name: 'child-consumer',
  inject: ['printer'],
  apply(c: Context) {
    console.log(`  child 下启动的插件读到      : ${c.printer.prefix()}`)
  },
})
await ctx.plugin({
  name: 'root-consumer',
  inject: ['printer'],
  apply(c: Context) {
    console.log(`  root 下启动的插件读到       : ${c.printer.prefix()}`)
  },
})

// ─────────────────────────────────────────────────────────────
// 4. 与 isolate 的分工
// ─────────────────────────────────────────────────────────────
section('4. 与 isolate 的分工')
console.log('  isolate  → 换实现（同名服务的不同实例）')
console.log('  intercept → 换配置（同一个实例，不同调用方拿到不同参数）')
console.log(`  本课没有 isolate：三个读取点用的是同一个实例 ${String((ctx.printer as any)[symbols.original] === (child.printer as any)[symbols.original])}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · intercept 是「上下文层」的概念：不进 store、不换实例、只是 map 上的一层。
// · 作用域随 ctx 传播：`extend`/`isolate`/`intercept` 都会让子 ctx 继承它。
console.log('\n  · 源码：context.ts:145-151')
