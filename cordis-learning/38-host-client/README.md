# 38 · host / client 双端：两个互不可见的 Cordis 树

## 最重要的一句话

dsh 同时跑**两棵** Cordis 树：host（Node）和 client（浏览器）。它们不是「一棵树的两个视图」，
而是**两个独立 Context、两套服务、两套 fiber**。

本示例在同一个 Node 进程里创建两个 Context 来模拟两端 —— 真实的 client 树跑在浏览器里，
中间隔着 HTTP/WebSocket。

## 运行

```sh
node --import tsx/esm cordis-learning/38-host-client/index.ts
```

## 你会看到

```
──── 1. 服务不跨树 ────
  host.get('sessions')  ：2 条
  host.get('slots')     ：undefined   ← 看不到 client 的服务
  client.get('slots')   ：["sidebar","main"]
  client.get('sessions')：undefined   ← 看不到 host 的服务
```

```
──── 2. 一个插件，两个 fiber ────
  [probe] 在 host 树里激活，fiber uid=1
  [probe] 在 client 树里激活，fiber uid=1
  卸载 host 之后 → host: 4 disposed（已释放），client: 2 active（已激活）
```

同一个插件对象加载两份，得到两个 uid 相同（各自从 1 开始）但**互不相干**的 fiber。

```
──── 3. 桥接：client 通过 remote 读 host 数据 ────
  [sidebar] 通过 remote 拿到 2 条会话：重构登录流程 / 排查内存泄漏
```

## 关键点

**隔离是物理的。** 两棵树在不同进程里，没有共享内存可言。`ctx.get()` 只做本树解析，
跨端拿不到就是 `undefined`（`strict` 模式下），不会「悄悄变慢」也不会「偶尔失败」。

**依赖声明各写各的。** client 插件的 `inject` 只能写 client 侧存在的服务名。
你在 client 里写 `inject: ['sessions']` 会永远 `pending` —— 因为 host 的 `sessions`
从来没有跨过来。

**跨端只有一个入口：桥。** 真实 dsh 用 `remote` 服务的 RPC：client 侧调用被序列化后
发到 host，host 执行完再传回来。示例用一个同进程函数调用模拟这条通道。好处是
「哪些数据会过网」是显式可审计的。

**两半共享类型，不共享对象。** 一个包可以同时提供 host 与 client 两份实现，
在 `package.json` 的 `dsh.client` 里声明客户端入口。两边用同一套 TypeScript 类型，
但运行时各是各的模块实例。

## 试一试

把 `sidebarPlugin` 的 `inject: ['remote']` 改成 `inject: ['sessions']`，观察它永远停在
`pending`。再想一想：如果 client 真的能直接注入 host 的服务，那 RPC 边界、序列化成本、
权限控制该由谁来管？
