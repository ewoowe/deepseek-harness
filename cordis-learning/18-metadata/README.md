# 18 · symbols.metadata：拦截元数据的「类型标记」

## 学什么

- `Service<T>` 的 T 通过 `declare [symbols.metadata]: T` 挂在**类型层**。
- 它不产生运行时字段：`svc[Service.metadata]` 永远是 `undefined`。
- 它决定「哪些服务能 intercept」以及「配置长什么样」：`InjectKey` 只收录带 metadata 的服务名。
- 运行时真正传值的是 intercept 链（19 课）与 `resolveIntercept`（20 课）。

## 运行

```sh
node --import tsx/esm cordis-learning/18-metadata/index.ts
```

## 你会看到

```
──── 1. 类型有，运行时没有 ────
  符号本身                : Symbol(cordis.metadata)
  svc[Service.metadata]   : undefined
  自有属性里有它吗        : false

──── 2. 用 intercept 传值 ────
  消费者读到的             : {"intercept":{"level":3,"label":"from-scope"}}

──── 3. 编译期约束 ────
  'gauge' 在 InjectKey 里       : true
  'reflect' 在 InjectKey 里     : false
  注意：仓库还留了一个宽松重载 intercept(name, config: any)，所以运行时不会拦；类型提示走的是 InjectKey 那个
```

## 关键点

**类型侧的三处联动：**

```ts
// 1. 服务声明自己的配置形状
class Gauge extends Service<GaugeIntercept> {}

// 2. InjectKey 只收集带 metadata 的服务
export type InjectKey = keyof {
  [K in keyof Context & string as Context[K] extends { [symbols.metadata]: any } ? K : never]: any
}

// 3. intercept 的 config 由它约束
intercept<K extends InjectKey>(name: K, config: Context[K] extends { [symbols.metadata]: infer T } ? T : never): this
```

源码里用两条类型断言当「哨兵」：

```ts
import type { InjectKey } from '../cordis'
const gaugeIsInterceptable: 'gauge' extends InjectKey ? true : false = true
const reflectIsInterceptable: 'reflect' extends InjectKey ? true : false = false
```

一旦 `Gauge` 的 `Service<GaugeIntercept>` 声明被删掉，第一行就会变成 `false` 而赋值 `true`，`tsc` 立刻报错。

**为什么不用 `@ts-expect-error` 演示错误配置：** `Context.intercept` 同时有一个宽松重载 `intercept(name: string, config: any)`，任何参数都能匹配它，所以写错配置在类型上并不报错——真正给编辑器提示的是 `InjectKey` 约束的那个重载。

**运行时为什么必须有 `undefined`：** `declare` 字段不 emit 代码；配置的真正载体是 `ctx[symbols.intercept]` 这层 map。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/service.ts:30` | `declare [symbols.metadata]: T` |
| `vendor/cordis/src/registry.ts:22-24` | `InjectKey` 如何从 metadata 派生 |
| `vendor/cordis/src/context.ts:145` | `intercept` 的 config 类型来自 metadata |

## 试一试

1. 去掉 `Service<GaugeIntercept>` 的类型参数，看 `ctx.intercept('gauge', …)` 是否还通过 `tsc`。
2. 把 `label` 改成必填字段，观察 `ctx.intercept` 的报错变化。
3. 打印 `String(symbols.metadata)`：所有 cordis 副本共享同一个 `Symbol.for` 键。
