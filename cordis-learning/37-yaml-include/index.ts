/**
 * 37 · YAML + Include：从 cordis.yml 装载条目树
 *
 * 学什么
 *   1. `Include` 把 YAML 条目列表变成 Loader 的 entry 树。
 *   2. 真实 dsh 启动时也是 `Loader` + `cordis:include`，不是手写每个插件。
 *   3. `name:` 是相对配置文件解析的模块路径，`config:` 原样交给插件。
 *   4. `inject:` 写在条目上，可以在不改插件源码的情况下声明依赖。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/37-yaml-include/index.ts
 *
 * 注意
 *   Include 源码依赖 `yaml` 包。如果报 `Cannot find package 'yaml'`，
 *   请先在仓库根执行 `pnpm install`，或确保 vendor/include 能解析到 yaml。
 */
import { Context } from '../cordis.ts'
import { Loader, type EntryOptions } from '../../vendor/loader/src/index.ts'
import { Include } from '../../vendor/include/src/index.ts'
import { section, stateLabel, tick } from '../lib.ts'

const ctx = new Context()
const loader = new Loader(ctx, {
  baseUrl: new URL('./', import.meta.url).href,
})

// Loader 内部还会异步挂载 isolate 插件，先让出一拍（原因见 34）。
await tick()

// 把 Include 注册成内置插件，条目里就可以写 name: cordis:include。
loader.builtins.include = Include

const includeEntry: EntryOptions = {
  id: 'include',
  name: 'cordis:include',
  config: {
    path: new URL('./cordis.yml', import.meta.url).href,
    enableLogs: true,
  },
}

await loader.create(includeEntry)

// 等根条目和 Include 子树里的所有 entry/fiber 稳定。
await loader.await()

section('1. 从 YAML 装载出来的条目树')
for (const entry of loader.entries()) {
  const state = entry.fiber ? stateLabel(entry.fiber.state) : '（无 fiber）'
  console.log(`  ${entry.options.id.padEnd(20)} ${state}`)
}

section('2. 小结')
console.log('  · YAML 只是条目的来源；Include 负责解析，Loader 负责建树。')
console.log('  · 条目的 name 相对 cordis.yml 解析，config 原样传给 apply。')
console.log('  · 条目级 inject 与插件里 export const inject 会合并。')
