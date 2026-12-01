# 01 · 最小插件与 Fiber

## 学什么

- `new Context()` 是组合的根，一切插件都长在它下面。
- 插件有三种形状：**对象** `{ name, apply }`、**函数**、**类**。对象形式能携带
  `name` / `inject` 等元数据，最常用；函数形式最短，但没地方写元数据。
- `ctx.plugin(plugin, config)` 每次调用都会创建一个 **fiber**。同一个插件对象加载两次
  就是两个独立 fiber、两个 uid —— 插件是「类定义」，fiber 是「一次加载」。
- 加载是**异步**的：`plugin()` 返回时 fiber 还在 `loading`，`apply` 要到微任务里才执行。

## 运行

```sh
node --import tsx/esm cordis-learning/01-hello-plugin/index.ts
```

## 你会看到

```
──── 1. 根上下文 ────
根 fiber：uid=0 状态=2 active（已激活）

──── 2. 加载是异步的 ────
plugin() 刚返回：1 loading（加载中）
注意上面这行：apply 的日志还没出现，说明同步代码里它还没跑。
[greeter] apply 执行：text=你好，Cordis，自己的 fiber=uid 1
await fiber 之后：2 active（已激活）
```

## 三个容易踩的点

1. **不要用同步判断插件是否就绪。** `plugin()` 返回后立刻读状态，读到的永远是
   `loading`。要确认它真的起来了，就 `await fiber`（fiber 是 thenable）。
2. **`dispose()` 也不是同步完成的。** 同步返回时是 `5 unloading`，下一轮事件循环
   才是 `4 disposed`。
3. **根 fiber 的 uid 固定是 0**，它不是任何插件的加载结果，所以没有对应的 Loader 条目。

## 试一试

把 `await greeterFiber` 删掉，观察后面几段输出的顺序如何变化 —— 这是理解「异步激活」
最快的方式。
