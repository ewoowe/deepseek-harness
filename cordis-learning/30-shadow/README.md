# 30 · symbols.shadow：影子 ctx 与 defSite / useSite

## 学什么

- 进入服务的 **getter / 方法 / setter / invoke** 内部时，`this.ctx` 是一个**影子 ctx**（自带 `symbols.shadow`）。
- 影子把上下文拆成两份：`defSite`（`ctx[symbols.shadow]`）与 `useSite`（`Object.getPrototypeOf(ctx)`）。
- 影子由 `createShadow`（`utils.ts:153`）造出，`extend`（`context.ts:102`）负责往下传。
- 外部持有的 ctx 永远不是影子；`noShadow` 服务与绕过代理的 raw 调用是例外。

## 运行

```sh
node --import tsx/esm cordis-learning/30-shadow/index.ts
```

## 你会看到

```
──── 1. 服务内部 vs 外部 ────
root 上是否影子        : false
root.extend() 是否影子 : false
getter 内 this.ctx 是影子: true
方法内 this.ctx 是影子  : true

──── 2. defSite 与 useSite ────
getter: {"defSite":"probe-plugin","useSite":"root","same":false,"thisCtxIsShadow":true,"chronoImpl":"chrono@a"}

──── 3. 服务内部依赖按 defSite 解析 ────
  A 直接读 chrono               : chrono@a
  B 直接读 chrono               : chrono@b
  从 A 读 probe 时内部 chronoImpl: chrono@a
  从 B 读 probe 时内部 chronoImpl: chrono@a

──── 4. 影子向下传播 ────
  {"self":true,"extend":true,"isolate":true,"intercept":true}
```

三条结论：

1. 只在服务**内部**才看到影子；外部 `ctx` 与 `ctx.extend()` 都不是影子。
2. getter 里读 `this.ctx.logger` 时 `defSite=probe-plugin`（这段代码定义的地方）、`useSite=root`（谁读的）。
3. 服务内部依赖 `chrono` 永远解析到 **A 域**（defSite 的隔离域），即使调用方在 B 域。

## 关键点

**影子是怎么造的：**

```ts
function createShadow(useSite: Context, target: any, property: string | undefined, receiver: any) {
  if (!property) return receiver
  const value = getPropertyDescriptor(target, property)?.value
  if (!value) return receiver
  const defSite = (value[symbols.shadow] as Context | undefined) ?? value
  return withProp(receiver, property, useSite.extend({ [symbols.shadow]: defSite }))
}
```

`property` 是 tracker 的 `property`（服务是 `'ctx'`）。`value` 是服务实例自己的 `ctx` 字段 —— 也就是它**注册时**的上下文。于是影子的 `[symbols.shadow]` 指向注册处，原型链指向读取处。

**为什么需要它：**

| 归属 | 依据 | 后果 |
|---|---|---|
| 解析到哪个服务实现 | defSite | 服务内部依赖不随调用方隔离域漂移 |
| intercept 配置合并 | useSite | 调用方 scope 上的 `ctx.intercept()` 生效 |
| effect / 资源归属 | useSite | `this.ctx.effect()` 挂在调用方 fiber 上 |
| `this.ctx` 的可见性 | useSite | 服务内看到的是调用方的作用域 |

**传播：** `extend()` 会把 marker 复制到新对象外层，`isolate()` / `intercept()` 都走 `extend()`，所以影子派生出的 ctx 仍是影子（第 4 节全部 `true`）。

**两个例外：** `noShadow: true` 的服务（`logger`/`reflect`/`events`/`registry`）方法调用不建影子；用 `svc[symbols.original]` 拿 raw 后直接调用也不建（`this.ctx` 就是注册时的 ctx）。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/utils.ts:158` | `createShadow` 返回前：`value`（服务的 ctx 字段）、`defSite`、`useSite` 三者关系 |
| `vendor/cordis/src/utils.ts:174-175` | `defSite` / `useSite` 如何从影子拆出来 |
| `vendor/cordis/src/context.ts:102-108` | 影子 marker 在 `extend()` 里如何被复制 |
| `vendor/cordis/src/reflect.ts:205` | 读服务时 `defSite` 被用于 `locate(defSite, prop)` |

## 试一试

1. 在 `Probe` 的 getter 里打印 `this.ctx[symbols.shadow]?.fiber?.name`，对照 `defSite` 输出。
2. 把 `Probe` 注册在 `root` 而不是 `probe-plugin`，再看第 2 节：`defSite` 会变成 `root`。
3. 在 getter 里调用 `this.ctx.effect(() => () => {}, 'probe-effect')`，观察它挂在哪个 fiber 的 disposables 上（useSite）。
