# 33 · symbols.receiver：命名空间属性访问时「用户拿着谁」

## 学什么

- `ctx.accessor(name, { get(receiver) })` 的第一个参数就是 receiver。
- 括号形式 `ctx['svc.attr']` 拿不到它（`undefined`）；点号形式 `ctx.svc.attr` 会把服务的代理传进来。
- receiver 只活在一次属性访问里，由 `withProp(...)` 临时注入，不写回 ctx，也不是状态。
- 用 `receiver[symbols.original]` 可以还原出用户真正持有的原始实例。

## 运行

```sh
node --import tsx/esm cordis-learning/33-receiver/index.ts
```

## 你会看到

```
──── 1. 括号形式 vs 点号形式 ────
  ctx['origin.receiver'] → undefined
  ctx.origin.receiver    → object
  括号形式 receiver      : undefined
  点号形式 receiver      : [object Object]（类型 object）

──── 2. receiver 里能拿到什么 ────
  receiver[symbols.original] 存在: true
  原始实例 instanceof Origin     : true
  receiver 自己的 tracker        : {"associate":"origin","property":"ctx"}

──── 3. receiver 只活在一次访问里 ────
  ctx['origin.receiver'] 再读一次 : undefined
  两次读取是同一个对象吗          : false
```

## 关键点

**两条访问路径完全不同：**

| 写法 | 走哪条路 | receiver |
|---|---|---|
| `ctx['origin.receiver']` | `ReflectService.handler.get` → `props` 里是 accessor → `def.get.call(ctx, ctx[symbols.receiver], error)` | `undefined` |
| `ctx.origin.receiver` | 先拿到服务代理，代理的 get 陷阱发现 `useSite.reflect.props['origin.receiver']` → `Reflect.get(ctx, 'origin.receiver', withProp(ctx, symbols.receiver, receiver))` | 服务代理本身 |

```ts
if (tracker.associate && useSite.reflect.props[`${tracker.associate}.${prop}`]) {
  return Reflect.get(ctx, `${tracker.associate}.${prop}`, withProp(ctx, symbols.receiver, receiver))
}
```

注意这里用的是 `ctx`（不是 `useSite`），所以 `ctx.foo.bar` 与 `ctx['foo.bar']` 由同一个 def site 治理。

**为什么值得存在：** 同一个 ctx 上，不同调用方拿着的对象可能不同（例如 `a.catalog` 与 `b.catalog` 是两个隔离域的实现）。accessor 需要知道「这次是谁在问」，才能给出正确的视图。这也是它能与 27 课的命名空间属性拼装在同一套机制里的原因。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/reflect.ts:201` | `def.get.call(ctx, ctx[symbols.receiver], error)` —— receiver 的来源 |
| `vendor/cordis/src/utils.ts:187` | 点号重定向：`withProp(ctx, symbols.receiver, receiver)` |
| `vendor/cordis/src/utils.ts:55` | `withProps` 的实现：在 `get`/`set` 里优先返回注入值 |

## 试一试

1. 给 accessor 加 `set`，在 dot 形式赋值时打印 receiver，确认它同样被传入。
2. 把服务名改成 `'origin'` 之外的名字但保留 accessor 前缀，观察点号形式退化成普通属性（`props` 里找不到 `xx.receiver`）。
3. 在 accessor 里 `console.log(receiver[symbols.tracker])`，对比 `ctx.origin` 的 tracker：是同一份内容、不同代理。
