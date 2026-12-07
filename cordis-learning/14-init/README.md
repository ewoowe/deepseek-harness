# 14 · symbols.init：服务的初始化钩子

## 学什么

- 类式插件被 `ctx.plugin(Class)` 装载时，fiber 会 `new Class(ctx, config)`。
- `new` 之后、激活之前：先跑 `instance[symbols.initHooks]`（25 课），再调 `instance[symbols.init]()`。
- `[Service.init]()` 返回 Promise 时，fiber 会等它完成才算激活。
- 适合放「必须先于消费者完成」的异步准备（建连接、预热缓存）。

## 运行

```sh
node --import tsx/esm cordis-learning/14-init/index.ts
```

## 你会看到

```
──── 1. init 推迟激活 ────
  plugin() 返回后立刻看 : 1 loading（加载中）
  init 仍在等待时       : 1 loading（加载中）
  await 之后            : 2 active（已激活）
  执行顺序              : constructor → init 开始 → init 完成

──── 2. 消费者只在激活后才被唤醒 ────
  消费者激活，读到 hello() = widget
```

## 关键点

**执行顺序固定：**

```
new Class(ctx, config)
  → instance[symbols.initHooks] 逐个调用（同步遍历）
  → instance[symbols.init]()     （可返回 Promise，fiber 会等）
  → 服务对消费者可见（notify）
```

对应源码：

```ts
const instance = new runtime.callback(this.ctx, config)
for (const hook of instance?.[symbols.initHooks] ?? []) {
  hook()
}
return instance?.[symbols.init]?.()
```

**为什么把异步放 init 而不是构造函数：** 构造函数必须同步返回实例，且在构造函数里 `ctx.effect` 还不可用（fiber 尚未激活）；init 阶段这两点都已就绪。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/fiber.ts:278-284` | `new` → hooks → init 的完整顺序 |
| `vendor/cordis/src/fiber.ts:341-342` | 服务注册在激活时 notify 依赖者 |

## 试一试

1. 把 `[Service.init]` 改成抛错：fiber 会进入 `3 failed`，`await fiber` 会 reject。
2. 去掉 `setTimeout`，让 init 同步返回 `undefined`：状态会一次性变成 active。
3. 在 init 里调用 `this.ctx.effect(...)`，观察它被挂到本 fiber 的 disposables 上。
