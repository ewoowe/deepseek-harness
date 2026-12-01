# 05 · effect：把资源绑定到 fiber 生命周期

## 学什么

- `ctx.effect(主体, label)`：**主体现在执行**，它**返回的函数**在 fiber 卸载时执行。
- 一个插件可以注册多个 effect；同步 effect 之间是**逆序**（后申请的先释放）。
- effect 返回的 disposer 既能调用，也能 `await`，可用于「提前释放」。
- 支持异步 effect：主体可以是 `async`，返回的清理函数也可以是 `async`。
- fiber 卸载后再注册 effect 会抛错（`cannot create effect on inactive context`）。

## 运行

```sh
node --import tsx/esm cordis-learning/05-effects/index.ts
```

## 你会看到

```
──── 1. 加载插件 ────
  [A] 申请资源
  [B] 申请资源
  [C] 申请资源
  [C] 释放资源（手动提前）
  [D] 异步申请资源…
加载完成：2 active（已激活）

──── 2. 卸载插件 ────
  [B] 释放资源
  [A] 释放资源
  [D] 异步释放资源…
  [D] 异步释放完成
卸载完成：4 disposed（已释放）
```

B 先于 A 释放（同步 effect 逆序）；D 作为异步 effect 排在同步清理之后。
**不要依赖跨类型的精确先后**，只依赖「同一批之间逆序」。

## 为什么必须用它

插件随时可能被卸载：配置变更、依赖消失、热更新、进程退出。手动在卸载路径里逐个释放
资源一定会漏，而且插件体**没有「退出函数」这个时机** —— `apply` 返回不等于插件结束。

所以 Cordis 把「释放」拆出来单独登记：谁申请资源，谁就顺手登记怎么释放。

要挂到 effect 上的东西包括：

- `setInterval` / `setTimeout`
- socket、子进程、文件句柄
- `addEventListener`
- 各类 `register()` 返回的 disposer
- 临时目录、锁文件

## 关键点

**LIFO 不是随便定的。** 后申请的资源可能依赖先申请的（比如「先连数据库，再建连接池」），
逆序释放才安全。

**`label` 会进诊断信息。** 写「资源 A」不如写「redis 连接」，出问题时要靠它定位是谁没释放。

## 试一试

把 `void releaseC()` 注释掉，观察 C 的释放时机如何从「加载时」变成「卸载时」。
