/**
 * 17 · 带命名空间的 ctx 属性，以及 receiver 的传递
 *
 * 学什么
 *   1. `ctx.mixin(source, ['a'])` 把服务成员提升到 ctx 的**裸名字**上 → `ctx.a`。
 *   2. 用 `ctx.accessor('svc.a', …)` 可以注册一个**带点号**的 ctx 属性，
 *      也就是「命名空间」属性：`ctx['svc.a']`。
 *   3. 一旦该属性存在，`ctx.svc.a`（点号形式）就不再返回原始成员，
 *      而是被**重定向**到同一个 accessor —— 两种拼写共用一份实现。
 *   4. 重定向时，框架通过 `symbols.receiver` 把「调用方实际持有的对象」
 *      传给 accessor；括号形式 `ctx['svc.a']` 拿不到这个值。
 *   5. 有一个必须避开的写法：`mixin` 的字典形式若把 ctx 键设成
 *      `服务名.成员名`，生成的 accessor 会读回自己 → 无限递归。
 *
 * 为什么这条路径在仓库里看不到
 *   `vendor` 与 `packages` 中没有任何带点号的 accessor，`mixin` 的既有调用都用
 *   数组形式（裸名字）。这是「既要命名空间、又要两种拼写一致」预留的扩展点。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/15-namespaced-ctx-props/index.ts
 */
import { Context, Service, symbols } from '../cordis.ts'
import { section, tick } from '../lib.ts'

// 接口里可以直接写带点号的键，这样 `ctx['catalog.summary']` 才有类型。
declare module '../cordis.ts' {
  interface Context {
    /**
     * ctx 上看到的 catalog：实例成员 + 命名空间 accessor 提供的成员。
     *
     * 之所以要单独一个视图类型：`summary` / `trace` / `whoAmI` 是注册在 ctx 上的
     * accessor，**不在实例上**。直接把它们声明进 `Catalog` 类会让类型与运行时不符
     * （`instance.summary` 实际是 undefined）。
     */
    catalog: CatalogView
    /** 裸名字：由 mixin 的数组形式注册。 */
    write: (row: string) => number
    /** 命名空间形式：手写 accessor，名字含点号。 */
    'catalog.summary': string
    /** 只用于观察 receiver。 */
    'catalog.trace': string
    /** 通过命名空间调用服务方法，用于验证归属。 */
    'catalog.whoAmI': () => Context
  }
}

/** `ctx.catalog` 的类型：服务实例 + 那些命名空间成员。 */
interface CatalogView extends Catalog {
  readonly summary: string
  readonly trace: string
  whoAmI(): Context
}

/** 一个普通服务，用来被提升到 ctx 上。 */
class Catalog extends Service {
  /** 只给本类与示例读，故意不设成 public API。 */
  readonly rows: string[] = []

  constructor(ctx: Context) {
    super(ctx, 'catalog')
  }

  /**
   * @param row - 一行内容。
   * @returns 写入后的总行数。
   */
  write(row: string): number {
    this.rows.push(row)
    return this.rows.length
  }

  /**
   * @returns 本次调用看到的上下文，用于验证归属。
   *
   * 注意方法名与下面注册的 ctx 属性名（`catalog.whoAmI`）**不同** ——
   * 命名空间属性的实现一旦读回自己同名的成员，就会无限递归（见第 5 节）。
   */
  currentContext(): Context {
    return this.ctx
  }
}

const ctx = new Context()
await ctx.plugin(Catalog)

// ─────────────────────────────────────────────────────────────
// 1. 只有裸名字时
// ─────────────────────────────────────────────────────────────
section('1. 裸名字的 mixin 不会产生命名空间')
ctx.mixin('catalog', ['write'])

console.log(`  typeof ctx.write         : ${typeof ctx.write}          ← 被提升了`)
console.log(`  typeof ctx['catalog.summary'] : ${typeof ctx['catalog.summary']}   ← 还没有`)
console.log(`  typeof ctx.catalog.write   : ${typeof ctx.catalog.write}      ← 代理上的原始方法`)
console.log('  注意：点号能读到 write，只是因为服务本身有这个方法，并没有经过任何 accessor。')

// ─────────────────────────────────────────────────────────────
// 2. 注册命名空间属性
// ─────────────────────────────────────────────────────────────
// 关键：accessor 的实现去读 `this['catalog']`，**但不读** `catalog.summary` 本身。
// 这一条是硬性要求 —— 读回同名成员会触发第 5 节那个递归。
ctx.accessor('catalog.summary', {
  get() {
    // `this` 是访问发生时的上下文；`this['catalog']` 会拿到 traceable 代理。
    return `${String(this['catalog'].rows.length)} 行`
  },
})

section('2. 两种拼写都可用')
console.log(`  ctx.catalog.write('a')      → ${String(ctx.catalog.write('a'))}`)
console.log(`  ctx.write('b')            → ${String(ctx.write('b'))}`)
console.log(`  ctx['catalog.summary']      → ${ctx['catalog.summary']}`)
console.log(`  ctx.catalog.summary         → ${ctx.catalog.summary}`)
console.log('  最后两行走的是同一个 accessor —— 命名空间只是入口，不是副本。')

// ─────────────────────────────────────────────────────────────
// 3. receiver：只有点号形式才带
// ─────────────────────────────────────────────────────────────
const seen: string[] = []
ctx.accessor('catalog.trace', {
  get(receiver) {
    seen.push(receiver === undefined
      ? 'undefined'
      : `有值（可还原原实例：${String(receiver[symbols.original] instanceof Catalog)}）`)
    return 'trace'
  },
})

section('3. accessor 收到的 receiver 不同')
console.log(`  ctx['catalog.trace'] → ${ctx['catalog.trace']}`)
console.log(`  ctx.catalog.trace    → ${ctx.catalog.trace}`)
console.log(`  括号形式: ${seen[0]}`)
console.log(`  点号形式: ${seen[1]}`)
// receiver 只在一次属性访问期间存在，是通过一个临时 withProps 代理注入的，
// 不会写到 ctx 上 —— 所以它表示「用户此刻拿着谁在访问」，而不是状态。

// ─────────────────────────────────────────────────────────────
// 4. 经过命名空间转发，归属仍然正确
// ─────────────────────────────────────────────────────────────
ctx.accessor('catalog.whoAmI', {
  get() {
    // 读的是 `currentContext`，不是 `whoAmI` —— 名字必须错开。
    return () => this['catalog'].currentContext()
  },
})

section('4. this.ctx 是否还是调用方')
let consumerCtx: Context | null = null
let observed: Context | null = null

// 用函数读取，避免 TS 把「回调里才发生的赋值」当成不存在而收窄成 null（同 05–07）。
const currentConsumer = (): Context | null => consumerCtx
const currentObserved = (): Context | null => observed

await ctx.plugin({
  name: 'consumer',
  // 插件体内读服务必须先声明依赖，否则 ctx.catalog 会抛
  // `cannot get property "catalog" without inject`。
  inject: ['catalog'],
  apply(c: Context) {
    consumerCtx = c
    observed = c.catalog.whoAmI()
  },
})
await tick()

console.log(`  this.ctx === 消费插件上下文 : ${String(currentObserved() === currentConsumer())}`)
console.log(`  this.ctx.fiber === 消费者 fiber : ${String(currentObserved()?.fiber === currentConsumer()?.fiber)}`)
console.log('  身份不等但 fiber 相同 —— 归属看 fiber，不看对象身份。')
console.log('  （转发的 accessor 拿到的 this 是一个只覆盖了 receiver 的包装对象，')
console.log('    所以 === 为 false；监听器 / effect 记在哪个 fiber 上才是实质。）')

// ─────────────────────────────────────────────────────────────
// 5. 一个必须避开的写法
// ─────────────────────────────────────────────────────────────
// `mixin` 的字典形式把 ctx 键设成 `服务名.成员名` 时：
//   mixin 生成的 accessor 读 `this['catalog'].write`
//   → traceable 代理发现 props['catalog.write'] 存在
//   → 重定向回同一个 accessor → 无限递归
section('5. mixin 字典 + 同名成员 = 递归')
const ctx2 = new Context()
await ctx2.plugin(Catalog)
ctx2.mixin('catalog', { write: 'catalog.write' })
try {
  void ctx2['catalog.write']('x')
  console.log('  没有递归（意外）')
} catch (error) {
  console.log(`  ${(error as Error).constructor.name}: ${String((error as Error).message).slice(0, 42)}`)
}
console.log('  命名空间属性的实现不能回头读同名成员；要转发就换一个不同的名字。')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 命名空间属性 = 「名字里带点号的 accessor」，它的实现必须自给自足。
// · 两种拼写汇到同一个 accessor，所以不存在两套行为要同步维护。
// · receiver 只在点号路径注入，语义是「用户实际持有的那个对象」。
// · 这也是为什么它至今没被用到：自然的命名方式（mixin 字典 + 同名）恰好会递归。
