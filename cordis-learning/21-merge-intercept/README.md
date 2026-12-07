# 21 · symbols.mergeIntercept：多来源拦截元数据如何合并

## 学什么

- 拦截配置来自多层：使用方祖先链上的 `ctx.intercept()`，以及定义方 fiber 的 `inject` 元数据。
- 默认合并是 `Object.assign({}, ...values)`：**靠后的覆盖靠前的**。
- 覆盖 `[Service.mergeIntercept]` 可以自定义策略（示例：数组拼接）。
- 合并结果只出现在 `resolveIntercept()` 里，服务自己不用关心来源。

## 运行

```sh
node --import tsx/esm cordis-learning/21-merge-intercept/index.ts
```

## 你会看到

```
──── 1. 自定义合并：数组叠加 ────
  root 读（无 intercept）  : {"tags":[]}
  layer1 读                : {"tags":["root"]}
  layer2 读                : {"tags":["root","child"]}

──── 2. 默认合并：后写覆盖 ────
  layer1 读                : {"level":1}
  layer2 读                : {"level":2}

──── 3. 顺序规则 ────
  resolveIntercept 收集顺序：
    1) 使用方 ctx 的 intercept 链：从最近的祖先往前，unshift 到数组最前
    2) 定义方 fiber 的 inject 元数据：再 unshift 到最前（优先级最高）
    3) merge.apply(this, values) 按这个顺序合并
```

## 关键点

**为什么必须能自定义：**

| 配置形态 | 默认 Object.assign | 叠加型语义 |
|---|---|---|
| `{ level: 2 }` | 后写覆盖，正确 | — |
| `{ tags: ['a'] }` | 只剩最后一层，**丢信息** | 需要 `flatMap` 拼接 |

```ts
[Service.mergeIntercept](...values: ChainIntercept[]): ChainIntercept {
  return { tags: values.flatMap((value) => value.tags ?? []) }
}
```

注意第 3 节的顺序：`values` 是「fiber.inject 在最前，祖先 intercept 从远到近」，所以 `flatMap` 得到 `['root', 'child']`，而 `Object.assign` 会让「最近的一层」获胜。

**覆盖时的两条纪律：**

1. 返回新对象，不要就地改入参（入参是各层共享的原始配置）；
2. 幂等：同一个 `values` 多次合并结果一致（诊断工具会重复读）。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/service.ts:86-88` | 默认实现 `Object.assign({}, ...values)` |
| `vendor/cordis/src/service.ts:110` | 调用点：`merge.apply(this, values)` |
| `vendor/cordis/src/service.ts:99-109` | `values` 的收集顺序 |

## 试一试

1. 把 merge 换成「取并集但去重」，再对比 `layer2` 的输出。
2. 让 merge 返回 `undefined`，观察 `resolveIntercept()` 的返回值（下游会按可选字段处理）。
3. 在 `layer2` 与 `layer1` 上都设置 `level`，确认「最近者胜」。
