# 34 · Loader：用配置树装载插件

## 为什么需要这一阶段

前十个示例都是手写 `ctx.plugin(...)`。真实应用里没人这么干 —— 插件由 **Loader**
从「条目（entry）」装载，而条目来自配置文件。这一节开始讲装配层。

## 学什么

- 一个条目是 `{ id, name, config?, inject?, disabled?, isolate? }`：
  `name` 是**可被 import 的模块说明符**，`config` 原样传给插件的 `apply`。
- `loader.create / update / remove` 改树；树再驱动 fiber。
- 依赖可以写在模块里（`export const inject`），也可以写在条目上（`inject: [...]`）——
  两者最终合并进 fiber 的 inject 表。条目级的好处是不用发版就能改依赖。
- **Loader 自己的内部插件也是异步激活的**，装载前必须等一拍。

## 运行

```sh
node --import tsx/esm cordis-learning/34-loader-basics/index.ts
```

## 你会看到

```
──── 1. create：装载 greeter ────
  [greeter] 装载完成，config.text = 你好
  create 返回条目 id：greeter
  [reporter] 读到 greeter：你好，世界

──── 3. update：改 config ────
  [greeter] 装载完成，config.text = 你好呀
  [reporter] 读到 greeter：你好呀，世界
```

改一个条目的 `config`，观察 `greeter` 的 `apply` **又执行了一次** —— 条目更新 = fiber 重载，
依赖它的 `reporter` 也跟着重建。

```
──── 4a. 移除后的树 ────
  reporter   name=./plugins/reporter.ts fiber=0 pending（等待依赖）
```

移除 `greeter` 后，`reporter` 的条目还在树里，但 fiber 退回 `pending`。

## 一个必须知道的坑

`Loader` 的构造函数末尾会 `ctx.plugin(isolate)`，而那个插件的 fiber 是**异步**激活的。
它注册的 `loader/entry-init` 监听器负责给每个条目分配自己的隔离映射。如果你在它之前
调用 `create()`，会得到：

```
TypeError: Cyclic __proto__ value
    at Object.setPrototypeOf (...)
    at isolate.ts:124
```

所以示例里第一件事就是 `await tick()`。dsh 自己的 boot 流程同样先 await 再建树。

## 试一试

把 `create` 里的 `inject: ['greeter']` 删掉，改成在 `reporter.ts` 里直接
`ctx.get('greeter')`，然后先装载 reporter、后装载 greeter —— 观察 reporter 拿到
`undefined` 并且**再也不会自动重试**。这就是把依赖声明降级成手工判空的代价（回顾 06）。
