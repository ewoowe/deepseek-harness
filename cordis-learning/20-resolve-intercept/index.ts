/**
 * 20 · symbols.resolveIntercept：这次调用能看到哪些拦截配置
 *
 * 学什么
 *   1. `this[Service.resolveIntercept]()` 返回「当前调用方视角」合并后的配置。
 *   2. 来源有两个：使用方 ctx 的 intercept 链、定义方 fiber 的 `inject` 元数据。
 *   3. 优先级：**最近的祖先 intercept 最高**，更远的祖先次之，fiber inject 最弱。
 *   4. 它只读不写；配置的写入在 19 课（`ctx.intercept()`）。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/20-resolve-intercept/index.ts
 */
import { Context, Service } from '../cordis.ts'
import { section } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    post: Post
  }
}

/** 拦截配置形状。 */
interface PostIntercept {
  level?: number
  from?: string
}

/** 只负责把当前生效配置打出来的服务。 */
class Post extends Service<PostIntercept> {
  constructor(ctx: Context) {
    super(ctx, 'post')
  }

  /** @returns 当前可见的合并配置。 */
  seen(): PostIntercept {
    return this[Service.resolveIntercept]()
  }
}

const ctx = new Context()
await ctx.plugin({ name: 'post-plugin', apply(c: Context) { new Post(c) } })

// ─────────────────────────────────────────────────────────────
// 1. 没有任何 intercept
// ─────────────────────────────────────────────────────────────
section('1. 没有 intercept 时')
console.log(`  root 读        : ${JSON.stringify(ctx.post.seen())}`)

// ─────────────────────────────────────────────────────────────
// 2. 逐层叠加 intercept
// ─────────────────────────────────────────────────────────────
section('2. 逐层叠加')
const layer1 = ctx.intercept('post', { level: 1, from: 'root' })
const layer2 = layer1.intercept('post', { level: 2, from: 'child' })
console.log(`  layer1 读      : ${JSON.stringify(layer1.post.seen())}`)
console.log(`  layer2 读      : ${JSON.stringify(layer2.post.seen())}`)
console.log('  最近的一层胜出（默认 merge 是 Object.assign）')

// ─────────────────────────────────────────────────────────────
// 3. 两个来源比较：fiber.inject 最弱
// ─────────────────────────────────────────────────────────────
section('3. ctx.intercept 与 fiber inject')
await layer2.plugin({
  name: 'inject-consumer',
  inject: { post: { level: 99, from: 'fiber-inject' } },
  apply(c: Context) {
    console.log(`  插件内（inject 配置 + 祖先 intercept）: ${JSON.stringify(c.post.seen())}`)
  },
})

// ─────────────────────────────────────────────────────────────
// 4. 收集顺序
// ─────────────────────────────────────────────────────────────
section('4. 收集顺序（源码）')
console.log('  values = [fiber.inject, ...祖先 intercept（远→近）]')
console.log('  合并后 = 近距离的 intercept 覆盖远距离的，远距离覆盖 fiber.inject')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · resolveIntercept 是「读」的一侧；写入一侧在 ctx.intercept()（19 课）。
// · 想改变合并策略（叠加而非覆盖）覆盖 `[Service.mergeIntercept]`（21 课）。
console.log('\n  · 源码：service.ts:99-112')
