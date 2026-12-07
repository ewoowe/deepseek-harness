/**
 * 34 · Loader：用配置树装载插件
 *
 * 学什么
 *   1. 前十个示例都是手写 `ctx.plugin(...)`。真实应用里，插件由 **Loader** 从
 *      「条目（entry）」装载，条目来自配置文件。
 *   2. 一个条目 = `{ id, name, config?, inject?, disabled?, isolate? }`：
 *      `name` 是可被 import 的模块说明符，`config` 原样传给插件的 apply。
 *   3. 树是运行时的东西：`loader.create/update/remove` 改树，树再驱动 fiber。
 *   4. **Loader 自己的内部插件也是异步激活的**，装载前必须等它就绪（见下方注释）。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/34-loader-basics/index.ts
 */
import { Context } from '../cordis.ts'
import { Loader, type EntryOptions } from '../../vendor/loader/src/index.ts'
import { section, stateLabel, tick } from '../lib.ts'

const ctx = new Context()

// baseUrl 决定条目 name 的相对路径以谁为基准。这里指向本示例目录。
const baseUrl = new URL('./', import.meta.url).href
const loader = new Loader(ctx, { baseUrl })

// ── 必须等一拍 ────────────────────────────────────────────────
// Loader 的构造函数末尾会 `ctx.plugin(isolate)`，而那个插件的 fiber 是**异步**激活的。
// 它注册的 `loader/entry-init` 监听器负责给每个条目分配自己的 isolate 映射。
// 如果在这一拍之前 create()，条目拿不到隔离映射，_patchContext 里会出现
// `TypeError: Cyclic __proto__ value`。dsh 自己的 boot 流程同样先 await 再建树。
await tick()

/**
 * 创建一个条目。
 *
 * 为什么要包一层：`EntryTree.create()` 的签名把参数标成 `Omit<EntryOptions, 'id'>`，
 * 但运行时 `ensureId()` 明确支持显式 id —— 配置文件里的条目本来就都带 id。
 * 传一个已声明为 `EntryOptions` 的变量，可以绕开「对象字面量多余属性」检查。
 * @param options - 完整条目选项。
 * @returns 条目 id。
 */
function createEntry(options: EntryOptions) {
  return loader.create(options)
}

/**
 * 打印当前树里的所有条目。
 * @param title - 分节标题。
 */
function dump(title: string) {
  section(title)
  const entries = [...loader.entries()]
  if (entries.length === 0) {
    console.log('  （空）')
    return
  }
  for (const entry of entries) {
    console.log(`  ${entry.options.id.padEnd(10)} name=${entry.options.name} fiber=${stateLabel(entry.fiber?.state)}`)
  }
}

// ─────────────────────────────────────────────────────────────
// 1. 创建第一个条目
// ─────────────────────────────────────────────────────────────
section('1. create：装载 greeter')
const greeterId = await createEntry({
  id: 'greeter',
  name: './plugins/greeter.ts',
  config: { text: '你好' },
})
await loader.await()
console.log(`  create 返回条目 id：${greeterId}`)

// ─────────────────────────────────────────────────────────────
// 2. 条目级 inject：依赖没到齐就停在 pending
// ─────────────────────────────────────────────────────────────
// reporter 的模块里没有 inject，依赖写在条目上。
// greeter 此时已经提供，所以它应当立刻激活。
const reporterId = await createEntry({
  id: 'reporter',
  name: './plugins/reporter.ts',
  inject: ['greeter'],
})
await loader.await()
dump('2. 两个条目都在树里')

// ─────────────────────────────────────────────────────────────
// 3. 更新条目：config 变化会重载插件
// ─────────────────────────────────────────────────────────────
// update() 只传要改的字段；其余保持原值。
// 观察 greeter 的 apply 又执行了一次 —— 条目更新 = fiber 重载。
section('3. update：改 config')
await loader.update('greeter', { config: { text: '你好呀' } })
await loader.await()
dump('3a. 更新后的树')

// ─────────────────────────────────────────────────────────────
// 4. 移除条目：fibers 与它提供的服务一起消失
// ─────────────────────────────────────────────────────────────
section('4. remove：移除 greeter')
loader.remove(greeterId)
await loader.await()
await tick()
dump('4a. 移除后的树')
console.log('  注意 reporter 也被卸载了 —— 它的条目声明依赖 greeter，服务消失后条目仍在树里，但 fiber 退回 pending。')

// ─────────────────────────────────────────────────────────────
// 5. 直接查表
// ─────────────────────────────────────────────────────────────
section('5. loader.store')
console.log(`  store 里的 id：${Object.keys(loader.store).join(', ') || '（空）'}`)
console.log(`  reporter 的 fiber：${stateLabel(loader.resolve('reporter').fiber?.state)}`)

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · entry 是「配置」，fiber 是「配置跑起来的结果」。改配置 → 重建 fiber。
// · 条目的 name 就是模块说明符，所以插件的「身份」由它在包里的位置决定。
// · 下一节（12）把这张条目列表搬到文件里，让组合成为数据而不是代码。
