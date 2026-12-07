# 20 · symbols.resolveIntercept：这次调用能看到哪些拦截配置

## 学什么

- `this[Service.resolveIntercept]()` 返回「当前调用方视角」合并后的配置。
- 来源：使用方 ctx 的 intercept 链 + 定义方 fiber 的 `inject` 元数据。
- 优先级：最近的祖先 intercept 最高，更远的祖先次之，fiber inject 最弱。
- 它只读；写入一侧是 `ctx.intercept()`（19 课）。

## 运行

```sh
node --import tsx/esm cordis-learning/20-resolve-intercept/index.ts
```

## 你会看到

```
──── 1. 没有 intercept 时 ────
  root 读        : {}

──── 2. 逐层叠加 ────
  layer1 读      : {"level":1,"from":"root"}
  layer2 读      : {"level":2,"from":"child"}
  最近的一层胜出（默认 merge 是 Object.assign）

──── 3. ctx.intercept 与 fiber inject ────
  插件内（inject 配置 + 祖先 intercept）: {"level":2,"from":"child"}
```

第 3 节是重点：插件声明了 `inject: { post: { level: 99, from: 'fiber-inject' } }`，但结果仍是祖先 `child` 的值 —— **fiber inject 最后被 unshift 到数组最前，所以在 Object.assign 里最弱**。

## 关键点

```ts
[symbols.resolveIntercept](): T {
  const values: T[] = []
  let intercept = this.ctx[Context.intercept]
  while (this.name in intercept) {
    if (Object.hasOwn(intercept, this.name)) values.unshift(intercept[this.name])
    intercept = Object.getPrototypeOf(intercept)
  }
  const value = locate(this[symbols.caller] ?? this.ctx, this.name)?.fiber?.inject[this.name]
  if (!isNullable(value)) values.unshift(value)
  return merge.apply(this, values)
}
```

- `this.ctx` 是**使用方**（影子里的 useSite），所以 intercept 链取自调用方；
- `this[symbols.caller]` 是**定义方**，`fiber.inject` 取自服务注册处 —— 这条来源最弱，相当于「服务的默认配置」。

| 来源 | 强弱 | 典型用途 |
|---|---|---|
| 最近的 `ctx.intercept()` | 最强 | 调用方覆盖默认值 |
| 更远的祖先 `ctx.intercept()` | 中 | 应用级默认 |
| 服务注册 fiber 的 `inject` | 最弱 | 服务自带的声明式配置 |

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/service.ts:99-112` | 整个收集与合并过程 |
| `vendor/cordis/src/reflect.ts:205` | defSite 的确定（决定 `locate` 找哪份 fiber.inject） |

## 试一试

1. 只保留插件内的 `inject` 配置，去掉两层 `ctx.intercept()`，观察输出变成 `{"level":99,...}`。
2. 给 `Post` 换个 `mergeIntercept`（数组叠加），看三者的合并结果。
3. 在 `root` 上也 `intercept` 一次，确认「越近越强」仍然成立。
