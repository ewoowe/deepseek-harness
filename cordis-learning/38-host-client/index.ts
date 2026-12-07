/**
 * 38 · host / client 双端：两个互不可见的 Cordis 树
 *
 * 学什么
 *   1. dsh 同时跑**两棵** Cordis 树：host（Node）与 client（浏览器）。
 *      它们不是「一个树的两个视图」，而是两个独立 Context、两套服务、两套 fiber。
 *   2. 服务**不能跨树解析**。`client.get('sessions')` 拿不到 host 的会话服务。
 *   3. 跨端通信只能**显式桥接**：真实 dsh 用 `remote` 的 RPC 通道，
 *      本示例用一个同进程的函数调用模拟这条通道。
 *   4. 同一个插件对象可以在两棵树里各加载一份 —— 那是两个独立 fiber、独立生命周期。
 *
 * 本示例在同一个 Node 进程里创建两个 Context 来模拟两端；
 * 真实的 client 树跑在浏览器里，中间隔着 HTTP/WebSocket。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/38-host-client/index.ts
 */
import { Context } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

// ─────────────────────────────────────────────────────────────
// 准备两份「数据源」，模拟两端各自的领域对象
// ─────────────────────────────────────────────────────────────
const sessionsOnHost = [
  { id: 's-1', title: '重构登录流程' },
  { id: 's-2', title: '排查内存泄漏' },
]

// ─────────────────────────────────────────────────────────────
// 两棵树
// ─────────────────────────────────────────────────────────────
const host = new Context()
const client = new Context()

// host 侧：会话服务（Node 才能访问文件/数据库）
host.provide('sessions', {
  list: () => sessionsOnHost.map(session => session.title),
})

// client 侧：UI 服务（只有浏览器才有 slot 渲染）
client.provide('slots', {
  names: () => ['sidebar', 'main'],
})

section('1. 服务不跨树')
console.log(`  host.get('sessions')  ：${String(host.get('sessions')?.list().length)} 条`)
console.log(`  host.get('slots')     ：${String(host.get('slots'))}   ← 看不到 client 的服务`)
console.log(`  client.get('slots')   ：${JSON.stringify(client.get('slots')?.names())}`)
console.log(`  client.get('sessions')：${String(client.get('sessions'))}   ← 看不到 host 的服务`)

// ─────────────────────────────────────────────────────────────
// 2. 同一个插件，两份独立的 fiber
// ─────────────────────────────────────────────────────────────
// 插件对象被两棵树共用，但各自的加载互不相干。
const probe = {
  name: 'probe',
  apply(c: Context, side: string) {
    console.log(`  [probe] 在 ${side} 树里激活，fiber uid=${String(c.fiber.uid)}`)
  },
}

section('2. 一个插件，两个 fiber')
const hostProbe = host.plugin(probe, 'host')
const clientProbe = client.plugin(probe, 'client')
await Promise.all([hostProbe, clientProbe])
console.log(`  host 的 probe：${stateLabel(hostProbe.state)}`)
console.log(`  client 的 probe：${stateLabel(clientProbe.state)}`)

// 卸载其中一个，另一个不受影响。
hostProbe.dispose()
await tick()
console.log(`  卸载 host 之后 → host: ${stateLabel(hostProbe.state)}，client: ${stateLabel(clientProbe.state)}`)

// ─────────────────────────────────────────────────────────────
// 3. 显式桥接：模拟 remote RPC
// ─────────────────────────────────────────────────────────────
// 真实 dsh 里，client 的 `remote` 服务会把调用序列化后发给 host 侧的对应方法。
// 这里用同进程的直接调用模拟 —— 关键是「显式」：跨端访问必须经过一个桥，
// 而不是像同一棵树里那样直接 ctx.xxx。
section('3. 桥接：client 通过 remote 读 host 数据')

/** host 侧暴露给 client 的方法表。 */
const hostMethods: Record<string, (...args: unknown[]) => unknown> = {
  'sessions.list': () => host.get('sessions')?.list() ?? [],
  'sessions.count': () => host.get('sessions')?.list().length ?? 0,
}

// client 侧的 remote 服务
client.provide('remote', {
  /**
   * @param method - 方法名，格式为 `域.动作`。
   * @returns host 侧的返回值。
   */
  call: async (method: string): Promise<unknown> => {
    const handler = hostMethods[method]
    if (!handler) throw new Error(`unknown host method: ${method}`)
    return handler()
  },
})

// 一个 client 插件：它只依赖 client 的 remote，不知道 host 的存在
const sidebarPlugin = {
  name: 'sidebar',
  inject: ['remote'],
  async apply(c: Context) {
    const remote = c.get('remote') as { call(method: string): Promise<unknown> }
    const titles = await remote.call('sessions.list') as string[]
    console.log(`  [sidebar] 通过 remote 拿到 ${titles.length} 条会话：${titles.join(' / ')}`)
  },
}

await client.plugin(sidebarPlugin)
await tick(20)

// ─────────────────────────────────────────────────────────────
// 4. 桥接断了，client 侧要能优雅退化
// ─────────────────────────────────────────────────────────────
section('4. bridge 不可用时的行为')
const brokenRemote = {
  call: async (): Promise<unknown> => { throw new Error('RPC 通道已断开') },
}
try {
  await brokenRemote.call()
} catch (error) {
  console.log(`  [sidebar] 捕获到：${(error as Error).message}，降级为显示空列表`)
}

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · 两棵树的隔离是「物理」的：不同进程、不同服务、不同 fiber 空间。
// · 因此两边的 inject 声明也各写各的：client 声明 client 有的服务。
// · 跨端只有一个入口，就是桥（remote）。这也让「哪些数据会过网」变得可审计。
// · 同一个包可以同时提供两半：`package.json` 的 `dsh.client` 指向浏览器那一半，
//   两份代码共享 TypeScript 类型，但运行时对象绝不共享。
