# 26 · symbols.checkProto：inject 声明的「沿原型链合并」标记

## 学什么

- `Inject.resolve()` 把各种形状的 inject（数组 / 对象 / 类继承）归一成「服务名 → 配置」的 map。
- 普通对象形式只看**自有键**；带 `symbols.checkProto` 的 inject 会先合并原型链上的声明。
- 判断用 `Reflect.has`（含继承），所以「以父类 inject 为原型」的子对象自动带标记。
- `@Inject` 装饰类时创建的静态 `inject` 正是这种形态 + 标记，继承才生效。

## 运行

```sh
node --import tsx/esm cordis-learning/26-check-proto/index.ts
```

## 你会看到

```
──── 1. 装饰器产出的 inject ────
  Base.inject 的键            : ["alpha"]
  Base.inject 带 checkProto   : true
  Base.inject 的原型是 Object : false

──── 2. 不带标记：只看自有键 ────
  Plain.inject 带 checkProto  : false
  resolve(Plain.inject)       : {"beta":{"level":2}}
  继承来的 alpha 被忽略

──── 3. 以父类 inject 为原型：合并 ────
  Marked.inject 带 checkProto : true
  resolve(Marked.inject)      : {"alpha":null,"beta":{"level":2}}
  alpha 来自原型链，beta 来自自有键

──── 4. 数组形式 ────
  resolve(['a', 'b'])         : {"a":null,"b":null}
```

## 关键点

```ts
export function resolve(inject: Inject | null | undefined, result: Dict = Object.create(null)) {
  if (!inject) return result
  if (Array.isArray(inject)) {
    for (const name of inject) result[name] = null
  } else if (Reflect.has(inject, symbols.checkProto)) {
    Object.assign(result, resolve(Object.getPrototypeOf(inject)))
    for (const name of Object.keys(inject)) result[name] = inject[name] ?? null
  } else {
    for (const name of Object.keys(inject)) result[name] = inject[name] ?? null
  }
  return result
}
```

三条容易忽略的细节：

1. **`Reflect.has` 而不是 `Object.hasOwn`**：标记可以来自原型链，这正是「以父类 inject 为原型」能生效的原因；
2. **配置缺省写 `null`**：`inject[name] = undefined`（装饰器无配置）在 map 里记成 `null`，这样 `resolveIntercept` 的 `isNullable` 判断能识别；
3. **数组形式没有配置**：`['a','b']` → `{ a: null, b: null }`。

**为什么需要开关：** 如果没有它，任何「碰巧以某个带 inject 的对象为原型」的声明都会被继承，容易把上游的依赖偷偷带进来。标记让「继承」成为显式选择。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/registry.ts:40-43` | 类装饰器创建 inject 并打标 |
| `vendor/cordis/src/registry.ts:71-88` | `Inject.resolve` 的三条分支 |

## 试一试

1. 给 `Plain.inject` 手工 `Object.defineProperty(..., symbols.checkProto, { value: true })`，观察 `alpha` 出现（此时原型是 Object.prototype，不会真有 alpha —— 注意结论仍是 `{beta}`）。
2. 让 `Marked` 多继承一层（`Base ← Mid ← Marked`），确认 `resolve` 递归合并整条链。
3. 把 `Plain.inject` 改成 `Object.create(Base.inject)` 但不打标，观察它**已经**通过 `Reflect.has` 命中标记 —— 说明继承标记是自动的。
