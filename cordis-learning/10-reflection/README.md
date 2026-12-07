# 10 · 反射：查看「当前组合里到底有什么」

## 学什么

- `ctx.reflect.store` 是服务实现的登记表，**键是隔离符号**，值是实现记录。
- 一条实现记录（Impl）包含：服务名、自身 uid、提供者上下文、当前值、依赖它的 fiber 集合、
  隔离标签。
- `ctx.get(name)` 是「按作用域解析后的视图」；`reflect.store` 是「全部原始记录的并集」。
- 撤销服务后，记录立即从 `store` 消失，但 `reflect.props` 里的属性声明仍在。

## 运行

```sh
node --import tsx/esm cordis-learning/10-reflection/index.ts
```

## 你会看到

```
──── 1. reflect.store 里的全部实现 ────
  beta   impl.uid=1 提供者 fiber.uid=0 依赖者=0 值类型=object
         键 === impl.isolate：true
  alpha  impl.uid=2 提供者 fiber.uid=1 依赖者=0 值类型=object

──── 2. 一条 Impl 的字段 ────
  check, ctx, dependents, isolate, name, uid, value
```

`beta` 的提供者是 `fiber.uid=0`（根 fiber，因为它是 `ctx.provide` 直接在根上提供的）；
`alpha` 的提供者是 `fiber.uid=1`（`ctx.plugin(Alpha)` 那个 fiber）。

## 关键点

**store 的键是隔离符号，不是服务名。** 这正是「同名多实现」能共存的原因：每个隔离域
一份记录，键不同。

**Impl 上没有 `fiber` 字段。** 提供服务的 fiber 要从 `impl.ctx.fiber` 取 ——
`Impl.ctx` 是「提供者上下文」。这一点很多人会猜错。

**`reflect.props` 不等于服务列表。** 它既有服务声明（`{ type: 'service' }`），也有
`reflect` 用 mixin 暴露到 `ctx` 上的方法名（`on` / `emit` / `plugin` / `inject` ...）。
所以示例里会出现一大串方法名。

**回顾 06 的教训：** 想画完整的依赖图，`reflect.store` 只给了「谁提供」，还需要
registry 里每个 fiber 的 `inject` 声明（含嵌套子 fiber）才够。

## 试一试

在 08 的隔离示例里加一行 `ctx.isolate('speaker').plugin(Speaker, ...)`，然后打印
`Object.getOwnPropertySymbols(store).length` —— 你会看到同名服务在 store 里多了一条记录，
键不同。
