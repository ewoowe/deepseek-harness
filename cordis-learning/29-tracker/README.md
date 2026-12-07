# 29 · symbols.tracker：追踪代理的绑定信息

## 学什么

- 服务被 `ctx` 读出来时会被包成 traceable proxy，判定依据只有一条：**对象自身带 `symbols.tracker`**。
- tracker 三个字段：`property`（哪个属性被换成调用方 ctx）、`associate`（服务名，命名空间属性重定向用）、`noShadow`。
- `svc[symbols.original]` 拿原始对象；每次读取都是**新** proxy。
- `noShadow` 决定方法里的 `this` 是代理本身、还是影子对象。

## 运行

```sh
node --import tsx/esm cordis-learning/29-tracker/index.ts
```

## 你会看到

```
──── 1. tracker 里有什么 ────
提供者 fiber                 : 2 active（已激活）
ctx.meter === 原始对象       : false
ctx.meter[symbols.original] 是原始对象 : true
tracker                      : {"associate":"meter","property":"ctx"}
每次读取都是新代理           : true
原始对象上没有 tracker 的包装: true

──── 2. noShadow 决定方法里的 this ────
  noShadow=true  this 是代理=true  this 是原始=false this.ctx 是影子=false
  noShadow=false this 是代理=false this 是原始=false this.ctx 是影子=true
```

## 关键点

**判定入口只有一处：**

```ts
if (!isObject(value)) return value
if (Object.hasOwn(value, symbols.shadow)) return Object.getPrototypeOf(value)
const tracker = value[symbols.tracker]
if (!tracker) return value
return createTraceable(ctx, value, tracker)
```

所以「服务」与「普通对象」在读取路径上没有本质区别 —— 区别只是谁带了 tracker。`Service` 构造时会 `defineProperty(self, symbols.tracker, { associate: name, property: 'ctx' })`；`LoggerService` 这类手写的可调用服务自己 `defineProperty` 一份。

**`noShadow: true` 的意义：**

| | 方法里的 `this` | `this.ctx` |
|---|---|---|
| `noShadow: true`（logger/reflect/events/registry） | 代理本身（每次读取新代理） | 读取方 ctx，**不是**影子 |
| 默认 | 影子对象（`withProp` 包出来的临时 receiver） | 影子 ctx |

省掉影子能少一次 `extend()` + `Object.create`，代价是方法体内拿不到「定义方」信息；基础设施服务不需要它。

**tracker 是普通对象，可读不可依赖身份：** 通过代理读 `svc[symbols.tracker]` 会走 `Reflect.get`（symbol 分支直接透传），拿到的是原始对象上那份。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/utils.ts:126` | `value[symbols.tracker]` 是否为空 —— 这一行决定要不要包装 |
| `vendor/cordis/src/utils.ts:173-176` | `defSite` / `useSite` 的计算；`new Proxy` 前停下可看 tracker 内容 |
| `vendor/cordis/src/service.ts:58` | `defineProperty(self, symbols.tracker, tracker)` —— tracker 从哪里来 |

## 试一试

1. 把 `Meter` 改成 `noShadow: true`（构造后手工 `defineProperty` 覆盖 tracker），观察第 2 节两行输出互换。
2. 用 `ctx.reflect.trace({})` 包一个**没有** tracker 的对象：返回值就是它自己（`===` 成立）。
3. 打印 `Object.hasOwn(ctx.meter[symbols.original], symbols.tracker)`：原始对象上是 `true`，代理上读到的也是同一份。
