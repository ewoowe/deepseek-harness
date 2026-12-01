# 02 · 服务的提供与注入

## 学什么

- **服务**就是挂在 `ctx` 上的一个名字，由某个 fiber 用 `ctx.provide(name, value)` 提供。
- 插件用 `inject` 声明自己需要哪些服务。**缺一个就不加载**，停在 `pending` 等，而不是报错。
- 服务出现时，等待中的 fiber 会被自动唤醒；服务消失时，它退回 `pending`。
- 激活是异步的：`provide` 之后**同步看到的仍是 `loading`**，要 `await fiber` 才是 `active`。

## 运行

```sh
node --import tsx/esm cordis-learning/02-provide-inject/index.ts
```

## 你会看到

```
──── 1. 依赖缺失 ────
consumer 状态：0 pending（等待依赖）
ctx.get('greeter')：undefined

──── 2. 提供服务之后 ────
consumer 状态：1 loading（加载中）
ctx.get('greeter')：你好，世界
[consumer] 激活，读到服务返回：你好，世界
await consumerFiber 之后：2 active（已激活）

──── 3. 撤销服务之后 ────
consumer 状态：0 pending（等待依赖）
ctx.get('greeter')：undefined
```

## 关键点

**`inject` 是「硬依赖」，它带来一个很有用的保证：**

```ts
inject: ['greeter'],
apply(c) {
  // 能执行到这里，greeter 一定已经就绪。
  c.greeter.greet('世界')
}
```

插件体内**不需要**再写「服务是否可用」的判断 —— 不可用时它根本不会被调用。
这消灭了一大类 `if (!dep) return` 的防御代码。

**`ctx.get(name)` 和 `ctx.name` 不是一回事：**

| 写法 | 服务缺失时 |
|---|---|
| `ctx.greeter` | 抛错（`cannot get property ... without inject`） |
| `ctx.get('greeter')` | 返回 `undefined` |

探测用 `get`，确定要用就用属性访问。

**`provide` 的 disposer 与提供者的 fiber 绑定。** 插件卸载时服务自动撤销，依赖它的
插件随之退出 —— 这就是「依赖驱动」：组合变了，插件的存活状态跟着变。

## 试一试

把第四节「再提供一次」删掉，改成 `ctx.provide('greeter', ...)` 之后立刻读
`consumerFiber.state` 并断言它是 `2` —— 你会看到它其实是 `1`，从而明白为什么要 `await`。
