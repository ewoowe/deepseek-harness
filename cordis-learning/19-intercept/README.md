# 19 · symbols.intercept：把配置沿上下文链传下去

## 学什么

- `ctx.intercept(name, config)` 返回**子 ctx**，不修改父 ctx。
- 配置存在 `ctx[symbols.intercept]` 这条原型链上：子 map 以父 map 为原型。
- 只有在这些子 ctx 下启动的插件/服务才看得到这份配置（读侧见 20 课）。
- `isolate()` 换实现，`intercept()` 换配置，两者互不干扰。

## 运行

```sh
node --import tsx/esm cordis-learning/19-intercept/index.ts
```

## 你会看到

```
──── 1. intercept 返回子 ctx ────
  root 读        : (none)
  child 读       : child>
  child !== root : true

──── 2. 配置的组织方式 ────
  child map 的原型是 root map : true
  root map 里有什么           : []
  child map 里有什么          : ["printer"]

──── 3. 作用范围 ────
  child 下启动的插件读到      : child>
  root 下启动的插件读到       : (none)

──── 4. 与 isolate 的分工 ────
  isolate  → 换实现（同名服务的不同实例）
  intercept → 换配置（同一个实例，不同调用方拿到不同参数）
  本课没有 isolate：三个读取点用的是同一个实例 true
```

## 关键点

```ts
intercept(name: string, config: any) {
  const intercept = Object.create(this[symbols.intercept])
  intercept[name] = config
  return this.extend({ [symbols.intercept]: intercept })
}
```

- **不改父**：`Object.create(父 map)` 保证只新增一层；
- **可叠加**：连续 `intercept` 会形成一条 map 链，`resolveIntercept` 沿链收集；
- **不换实例**：第 4 节证明三个读取点拿到的是同一个原始对象。

**为什么它不是「配置注入」而不是「服务替换」：** 配置是随上下文传播的元数据，服务实例不变；需要不同实例时用 22 课的 `isolate`。

**类型约束来自 18 课：** `intercept(name, config)` 的 `name` 必须是声明过 metadata 的服务，`config` 形状由该 metadata 决定。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/context.ts:145-151` | `intercept()` 的实现 |
| `vendor/cordis/src/context.ts:101-108` | `extend()` 如何保留父层与影子标记 |
| `vendor/cordis/src/service.ts:101-107` | 读侧沿 map 原型链收集 |

## 试一试

1. 连续三次 `intercept('printer', ...)`，看 `resolveIntercept` 的合并顺序。
2. 在 `child` 下再 `isolate('printer')` 并注册另一个实现，确认「换实现」与「换配置」是两条独立的路。
3. 把 config 换成 `{ prefix: 'a> ', extra: 1 }`，观察 `read()` 只取自己关心的字段。
