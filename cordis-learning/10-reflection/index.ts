/**
 * 10 · 反射：查看「当前组合里到底有什么」
 *
 * 学什么
 *   1. `ctx.reflect.store` 是服务实现的登记表，键是**隔离符号**，值是实现记录。
 *   2. 一条实现记录（Impl）包含：服务名、自身 uid、提供者上下文、当前值、
 *      依赖它的 fiber 集合、隔离标签。
 *   3. `ctx.get(name)` 是「按作用域解析后的视图」；`reflect.store` 是「全部原始记录」。
 *      两者不是一回事：store 里能看到所有隔离域，get 只看到自己那一份。
 *   4. 撤销服务后，记录立即从 store 消失。
 *
 * 这层 API 是诊断工具的基础 —— dsh 的 plugin-graph 插件就是靠它 + registry
 * 拼出「谁提供了什么、谁依赖谁」的依赖图。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/10-reflection/index.ts
 */
import { Context, Service } from '../cordis.ts'
import { section, tick } from '../lib.ts'

declare module '../cordis.ts' {
  interface Context {
    alpha: Alpha
    beta: { hello(): string }
  }
}

/** 用 Service 提供的服务。 */
class Alpha extends Service {
  constructor(ctx: Context) {
    super(ctx, 'alpha')
  }

  hello(): string {
    return '来自 Alpha 类'
  }
}

/**
 * 把一条实现记录打印成一行。
 *
 * 这里按字段拆开传参，而不是直接收一个 Impl 对象：
 * `Impl` 类型没有从 cordis 的包入口导出（只存在于 reflect.ts 内部），
 * 用结构化的参数可以避免依赖一个不公开的类型。
 *
 * @param name - 服务名。
 * @param uid - 这次提供行为的 uid。
 * @param provider - 提供者上下文。
 * @param value - 当前服务值。
 * @param dependents - 依赖它的 fiber 数量。
 * @returns 一行可读描述。
 */
function describe(
  name: string,
  uid: number,
  provider: Context,
  value: unknown,
  dependents: number,
): string {
  // 注意：Impl 上没有 `fiber` 字段，提供服务的 fiber 要从它的 ctx 上取。
  return `${name.padEnd(6)} impl.uid=${String(uid)} `
    + `提供者 fiber.uid=${String(provider.fiber.uid)} `
    + `依赖者=${String(dependents)} `
    + `值类型=${typeof value}`
}

const ctx = new Context()

ctx.plugin(Alpha)
const releaseBeta = ctx.provide('beta', { hello: () => '来自 provide' })
await tick()

// ─────────────────────────────────────────────────────────────
// 1. 枚举所有服务实现
// ─────────────────────────────────────────────────────────────
section('1. reflect.store 里的全部实现')
const store = ctx.reflect.store
for (const key of Object.getOwnPropertySymbols(store)) {
  const impl = store[key]
  if (!impl) continue
  console.log(`  ${describe(impl.name, impl.uid, impl.ctx, impl.value, impl.dependents.size)}`)
  // 键就是隔离标签：同一个服务名在不同隔离域里会有不同的键。
  console.log(`         键 === impl.isolate：${String(key) === String(impl.isolate)}`)
}

// ─────────────────────────────────────────────────────────────
// 2. Impl 记录有哪些字段
// ─────────────────────────────────────────────────────────────
section('2. 一条 Impl 的字段')
const alphaKey = Object.getOwnPropertySymbols(store).find(key => store[key]?.name === 'alpha')
const alphaImpl = alphaKey ? store[alphaKey] : undefined
if (alphaImpl) {
  console.log(`  ${Object.keys(alphaImpl).sort().join(', ')}`)
  console.log('  其中 ctx 是「提供者上下文」，ctx.fiber 才是提供者 fiber。')
}

// ─────────────────────────────────────────────────────────────
// 3. props：声明过的上下文属性
// ─────────────────────────────────────────────────────────────
// reflect.props 里既有服务名（provide / Service 注册时登记的 { type: 'service' }），
// 也有 reflect 自己用 mixin 暴露到 ctx 上的方法名（on / emit / plugin ...）。
// 所以它是「上下文属性声明表」，不等于「服务列表」。
section('3. reflect.props 里登记的名字')
console.log(`  ${Object.keys(ctx.reflect.props).sort().join(', ')}`)

// ─────────────────────────────────────────────────────────────
// 4. get 与 store 的区别
// ─────────────────────────────────────────────────────────────
section('4. get 与 store')
console.log(`  ctx.get('alpha')：${ctx.get('alpha')?.hello() ?? 'undefined'}`)
console.log(`  store 里的实现数量：${Object.getOwnPropertySymbols(store).length}`)
console.log('  get 只返回「当前作用域解析得到的那一份」，store 是全部记录的并集。')

// ─────────────────────────────────────────────────────────────
// 5. 撤销后立即消失
// ─────────────────────────────────────────────────────────────
releaseBeta()
await tick()

section('5. 撤销 beta 之后')
const namesAfter = Object.getOwnPropertySymbols(store)
  .map(key => store[key]?.name)
  .filter((name): name is string => name !== undefined)
console.log(`  store 里还剩：${namesAfter.join(', ') || '（空）'}`)
console.log(`  ctx.get('beta')：${String(ctx.get('beta'))}`)
console.log(`  reflect.props 里仍然有 beta（属性声明不随实现撤销）：${'beta' in ctx.reflect.props}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · store 的键是隔离符号，不是服务名 —— 这正是「同名多实现」能共存的原因。
// · Impl.ctx 是提供者上下文；Impl.value 是当前值（Service 实例或 provide 的值）。
// · 想画依赖图还需要另一半信息：registry 里每个 fiber 的 inject 声明。
//   两者相交，才是「谁依赖谁」。
