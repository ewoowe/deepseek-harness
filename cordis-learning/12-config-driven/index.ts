/**
 * 12 · 配置驱动：从文件到条目树
 *
 * 学什么
 *   1. 组合可以是**数据**：一份条目列表（JSON/YAML）描述「装哪些插件、各自什么配置」。
 *   2. 补丁（patch）是**叠加**而不是替换：`insert` 加条目，`id` + 字段改条目，
 *      `disabled` 停条目。`applyPatches()` 是纯函数，不改原数组。
 *   3. 文件只是来源；把它 `loader.root.update(...)` 一下，树和 fiber 才开始存在。
 *   4. 这就是 dsh profile 的模型 —— 只不过它用 YAML，而且补丁有固定的层序。
 *
 * 为什么示例用 JSON 而不是 YAML
 *   dsh 真实读取的是 `cordis.yml`，由 `@deepseek-ai/cordis-plugin-include` 解析。
 *   本 checkout 里 include 的依赖（`yaml`）没有装进它自己的 node_modules，
 *   直接 import 会失败；而 patch 的组合逻辑（patch.ts）不依赖 yaml，可以独立运行。
 *   所以这里用 JSON 表达同一份「条目列表 + 补丁」，机制完全一致。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/12-config-driven/index.ts
 */
import { readFileSync } from 'node:fs'
import { Context } from '../cordis.ts'
import { Loader, type EntryOptions } from '../../vendor/loader/src/index.ts'
// 深路径导入：include 的入口会连带加载 yaml，而 patch 逻辑本身是独立的。
import { applyPatches, type PatchOptions } from '../../vendor/include/src/patch.ts'
import { section, stateLabel, tick } from '../lib.ts'

/**
 * 读一个 JSON 文件。
 * @param name - 相对本文件的名字。
 * @returns 解析后的值。
 */
function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8')) as T
}

/**
 * 打印树。
 * @param title - 分节标题。
 */
function dump(title: string, loader: Loader) {
  section(title)
  for (const entry of [...loader.entries()]) {
    const state = entry.fiber ? stateLabel(entry.fiber.state) : '（无 fiber）'
    console.log(`  ${entry.options.id.padEnd(8)} ${state}${entry.disabled ? '  [disabled]' : ''}`)
  }
}

const ctx = new Context()
const loader = new Loader(ctx, { baseUrl: new URL('./', import.meta.url).href })
await tick() // 等 Loader 内部的 isolate 插件就绪（原因见 11）

// ─────────────────────────────────────────────────────────────
// 1. 读文件
// ─────────────────────────────────────────────────────────────
const base = readJson<EntryOptions[]>('./cordis.json')
const patches = readJson<PatchOptions[]>('./cordis.patch.json')

section('1. 文件里的内容')
console.log(`  cordis.json       ：${base.length} 个条目 → ${base.map(e => e.id).join(', ')}`)
console.log(`  cordis.patch.json ：${patches.length} 条补丁`)

// ─────────────────────────────────────────────────────────────
// 2. 组合：base + 补丁
// ─────────────────────────────────────────────────────────────
// applyPatches 是纯函数：返回新数组，base 原封不动。
const composed = applyPatches(base, patches)

section('2. 组合之后的条目列表')
for (const entry of composed.data) {
  console.log(`  ${entry.id.padEnd(8)} disabled=${String(entry.disabled ?? false)} config=${JSON.stringify(entry.config ?? null)}`)
}
console.log(`  base 原数组未被改动：${base[1].disabled === undefined}`)

// ─────────────────────────────────────────────────────────────
// 3. 挂载：列表 → 树
// ─────────────────────────────────────────────────────────────
// root.update() 接收一份完整列表：不在列表里的条目会被移除，出现在列表里的被创建/更新。
await loader.root.update(composed.data)
await loader.await()
// 条目重建是异步的：等旧 fiber 卸载、新 fiber 激活都完成，日志顺序才稳定。
await tick(150)

section('3. 挂载结果')
dump('3a. 树里实际存在的条目', loader)
console.log('  echo-b 被补丁禁用 → 没有 fiber；echo-c 由补丁插入 → 已激活。')

// ─────────────────────────────────────────────────────────────
// 4. 再加一层补丁：后层覆盖前层
// ─────────────────────────────────────────────────────────────
// 这就是 profile 的「层」：更靠后的补丁覆盖更靠前的。
// 这里模拟一个用户层，把 echo-b 重新打开。
const userLayer: PatchOptions[] = [{ id: 'echo-b', disabled: false }]
const relaid = applyPatches(base, [...patches, ...userLayer])

section('4. 叠加用户层后的组合结果')
for (const entry of relaid.data) {
  console.log(`  ${entry.id.padEnd(8)} disabled=${String(entry.disabled ?? false)}`)
}
console.log('  echo-b 变回 enabled —— 只是数据层的覆盖，不需要改 base 文件。')

// 把这一层的结果落到树上。为了看清「单条目变更」的效果，
// 这里只更新 echo-b 而不是整表重挂（整表会 force 重建所有条目，日志很吵）。
await loader.update('echo-b', { disabled: false })
await loader.await()
await tick(150)

dump('4a. 树上的结果', loader)
console.log('  echo-b 回来了。')

// ─────────────────────────────────────────────────────────────
// 5. 清空整棵树
// ─────────────────────────────────────────────────────────────
await loader.root.update([])
await loader.await()
await tick(150)
dump('5a. 清空之后', loader)
console.log('  树里已没有条目（上面没有打印任何行）。')
console.log('  观察更上面的卸载日志：条目被移除时，effect 都执行了。')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 组合 = 一份列表 + 若干补丁层；层序即优先级。
// · 文件是「意图」，树是「现状」，fiber 是「现状在跑」。
// · dsh 的 profile 根永远是一张空列表 `[]`，所有内容都来自补丁层
//   （bundle 层 → profile 自己的 cordis.patch.yml → home 层 → --patch 覆盖）。
// · 下一节（13）专门讲补丁的语义细节。
