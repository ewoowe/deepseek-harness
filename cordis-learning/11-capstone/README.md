# 11 · 综合示例：一个插件化的小应用

把前面九个示例串起来，做一个「任务板」。

## 结构

```
board 服务（Service）
  ├─ logger 插件        ctx.inject 订阅事件，只观察
  ├─ alpha 插件         硬依赖 board，贡献一条任务
  └─ beta  插件         软依赖，board 出现后再贡献
```

## 运行

```sh
node --import tsx/esm cordis-learning/11-capstone/index.ts
```

## 你会看到

```
──── 1. 没有 board 时 ────
  logger：2 active（已激活）
  alpha ：0 pending（等待依赖）  ← 硬依赖，等待 board
  beta  ：2 active（已激活）  ← 软依赖，父插件已激活

──── 2. 提供 board ────
  [board] 建表
  [logger] 「beta」加了任务：补测试
  alpha：2 active（已激活）
  任务清单：["写文档","补测试"]
```

```
──── 3. 撤销 board ────
  [board] 拆表
  logger：2 active（已激活）（父插件仍在）
  alpha ：0 pending（等待依赖）  ← 退回 pending
  beta  ：2 active（已激活）（父插件仍在）
```

```
──── 5. 卸载所有插件 ────
  依赖者已全部退出。
  [board] 拆表
```

## 这个示例埋了一个真实的坑

第 2 节里，**logger 只收到了 beta 的任务，没收到 alpha 的**：

```
[logger] 「beta」加了任务：补测试
```

`alpha` 明明也 `add('写文档')` 了。原因是三个插件被唤醒的先后顺序**不保证**，
alpha 的写入发生在 logger 的订阅子 fiber 完成激活之前。

这不是 bug，是事件驱动系统的固有性质。**结论：不要假设「订阅之后能收到所有历史事件」。**
需要完整视图的一方，应该在订阅完成后主动读一次当前状态（本例中是 `board.list()`），
再用事件跟踪增量。

## 用到了哪些概念

| 概念 | 出现在哪 |
|---|---|
| `Service` / `super(ctx, name)` | `Board` |
| `inject` 硬依赖 | `alpha` |
| `ctx.inject` 软依赖 | `logger`、`beta` |
| `ctx.on` / `ctx.emit` | `Board.add` 与 `logger` |
| `ctx.effect` | `Board` 的「建表 / 拆表」 |
| 级联卸载 | 第 5 节 |
| `declare module` 扩充 | `Context.board`、`Events['board/added']` |

## 试一试

给 logger 补上「订阅后主动读一次」的逻辑，让它不再漏掉 alpha 的任务：

```ts
c.inject(['board'], (inner) => {
  inner.on('board/added', (task, by) => { /* ... */ })
  // 订阅之后补一次快照
  for (const task of inner.board.list()) console.log(`[logger] 已有任务：${task}`)
})
```

再跑一次，观察输出顺序的变化 —— 这就是「快照 + 增量」与「只靠事件」的区别。
