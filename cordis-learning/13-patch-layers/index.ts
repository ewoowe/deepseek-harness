/**
 * 13 · 补丁分层：profile 的组装模型
 *
 * 学什么
 *   1. 补丁（patch）是**叠加**，不是替换。一个组合 = 基态 + 若干层补丁。
 *   2. 四种动作：
 *        · `insert`         —— 追加条目（也可以插进某个 group 的 config）
 *        · `id` + 字段      —— 覆盖该条目的字段（config / disabled / inject ...）
 *        · `disabled`       —— 停用条目（fiber 不创建）
 *        · `name`           —— **校验**目标条目，不是改名！不匹配就整条补丁跳过
 *   3. 层序就是优先级：后面的层覆盖前面的。
 *   4. `applyPatches()` 是纯函数：返回新列表，基态原封不动。
 *
 * 这一节不启动 Loader，只演示组合本身 —— 因为组合是纯数据变换，
 * 把它和「树怎么跑」分开看，更容易看清 profile 的分层到底在做什么。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/13-patch-layers/index.ts
 */
import type { EntryOptions } from '../../vendor/loader/src/index.ts'
import { applyPatches, type PatchOptions } from '../../vendor/include/src/patch.ts'
import { section } from '../lib.ts'

/**
 * 打印一组条目（含 group 的子条目）。
 * @param list - 条目列表。
 * @param indent - 缩进层级。
 */
function show(list: readonly EntryOptions[], indent = 0): void {
  const pad = '  '.repeat(indent + 1)
  for (const entry of list) {
    const bits = [`id=${entry.id}`]
    if (entry.name) bits.push(`name=${entry.name}`)
    if (entry.group) bits.push('group')
    if (entry.disabled) bits.push('disabled')
    if (entry.config !== undefined && !Array.isArray(entry.config)) {
      bits.push(`config=${JSON.stringify(entry.config)}`)
    }
    console.log(`${pad}${bits.join('  ')}`)
    if (entry.group && Array.isArray(entry.config)) show(entry.config, indent + 1)
  }
}

/**
 * 把补丁里的 `%C` 占位符替换成实际参数，方便看到 loader 给出的警告。
 * @param format - 格式串。
 * @param args - 占位符参数。
 */
function warn(format: string, ...args: unknown[]): void {
  let index = 0
  console.log(`  [warn] ${format.replace(/%C/g, () => JSON.stringify(args[index++]))}`)
}

// ─────────────────────────────────────────────────────────────
// 基态：一个应用条目 + 一个分组
// ─────────────────────────────────────────────────────────────
const base: EntryOptions[] = [
  { id: 'app', name: 'pkg-app', config: { mode: 'dev' } },
  {
    id: 'grp',
    // group 条目也要有 name：它确实是要被装载的插件（dsh 的 `cordis:group`），
    // 只是它的作用是「承载一个子列表」，而不是提供业务逻辑。
    name: 'cordis:group',
    group: true,
    config: [
      { id: 'inner', name: 'pkg-inner' },
    ],
  },
]

section('0. 基态')
show(base)

// ─────────────────────────────────────────────────────────────
// 1. 四种补丁动作
// ─────────────────────────────────────────────────────────────
const patches: PatchOptions[] = [
  // ① name 不匹配 → 整条补丁被跳过（name 是「确认我改的是这个东西」）
  { id: 'app', name: 'WRONG-NAME' },

  // ② 覆盖字段：config 被整体替换（不是深合并）
  { id: 'app', config: { mode: 'prod' } },

  // ③ 停用条目
  { id: 'inner', disabled: true },
]

const result = applyPatches(base, patches, warn)

section('1. 应用三层补丁之后')
show(result.data)
console.log('  → app 的 name 没变（第一条因 name 不匹配被跳过）')
console.log('  → app 的 config 从 dev 变成 prod')
console.log('  → inner 被标记 disabled')

// ─────────────────────────────────────────────────────────────
// 2. 层序：后面的层覆盖前面的
// ─────────────────────────────────────────────────────────────
section('2. 层序决定优先级')
const bundleLayer: PatchOptions[] = [{ id: 'app', disabled: true }]
const userLayer: PatchOptions[] = [{ id: 'app', disabled: false }]

const bundleOnly = applyPatches(base, bundleLayer)
const withUser = applyPatches(base, [...bundleLayer, ...userLayer])

console.log(`  只有 bundle 层：disabled=${String(bundleOnly.data[0].disabled)}`)
console.log(`  叠加 user 层：  disabled=${String(withUser.data[0].disabled)}  ← 后层赢`)
console.log('  这正是 dsh 的顺序：bundle → profile → home → --patch 覆盖')

// ─────────────────────────────────────────────────────────────
// 3. 往分组里插条目
// ─────────────────────────────────────────────────────────────
section('3. 分层组：insert 到 group')
const grouped = applyPatches(base, [
  { id: 'grp', insert: [{ id: 'inner2', name: 'pkg-inner2' }] },
])
show(grouped.data)
console.log('  → inner2 被追加进 grp 的 config 列表')

// ─────────────────────────────────────────────────────────────
// 4. 纯函数：基态不被修改
// ─────────────────────────────────────────────────────────────
section('4. 基态是否被污染')
console.log(`  base[0].config = ${JSON.stringify(base[0].config)}  ← 仍是 dev`)
console.log(`  base[1].config 子条目数 = ${(base[1].config as EntryOptions[]).length}  ← 仍是 1`)
console.log('  applyPatches 内部先 structuredClone，所以每次组合都从干净的基态开始。')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 补丁只能「加」和「改」，不能「删」条目 —— 删除靠把整份列表换掉。
// · 想让一个条目消失，用 `disabled: true`；想彻底移除，直接改基态列表。
// · `name` 是防误伤的护栏：id 撞了但包不对时，补丁不会静默改错东西。
// · dsh 的 profile 根永远是空列表 `[]`，所有内容都是补丁 insert 出来的；
//   这也解释了为什么「profile 的 cordis.yml 是空的」却还能装那么多插件。
