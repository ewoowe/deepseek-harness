# 17 · symbols.effect：effect 返回物上的诊断元数据

## 学什么

- `ctx.effect(fn, label)` 返回的 disposer 上挂着 `symbols.effect` 诊断树。
- 子节点怎么产生：**把内层 effect 的 disposer 作为外层回调的返回值**，外层 runner 收集它时把元数据塞进 `children`。
- 树只用于观测（`fiber.getEffects()` 就是读它）；释放顺序由 disposables 逆序决定。
- `label` 是唯一能让人读懂「这堆资源属于谁」的东西。

## 运行

```sh
node --import tsx/esm cordis-learning/17-effect/index.ts
```

## 你会看到

```
──── 1. effect 树的形状 ────
  outer 的 label        : outer
  children 数量         : 2
  children 的 label     : inner-a, inner-b

──── 2. fiber.getEffects() ────
  当前表里的 effect 树  : outer
  它读的就是这些 label + children，用于诊断「谁还活着 / 谁没释放」

──── 3. 释放顺序 ────
  inner-b 释放
  inner-a 释放
  实际顺序是 inner-b → inner-a（disposables 逆序），与 children 数组顺序无关
```

## 关键点

**元数据的生成与收集：**

```ts
const meta: EffectMeta = { label, children: [] }
const runner: EffectRunner<boolean> = {
  ...
  collect: (dispose) => {
    disposables.push(dispose)
    this._disposables.delete(dispose)
    if (dispose[symbols.effect]) {
      meta.children.push(dispose[symbols.effect])
    }
  },
}
...
const wrapper = defineProperty(() => { ... }, symbols.effect, meta)
```

- `children` 只收「带 `symbols.effect` 的 disposer」，所以普通清理函数不会成为节点；
- 内层 effect 的 disposer 是 `defineProperty(..., symbols.effect, meta)` 的产物，所以返回它就会成为子节点；
- **释放顺序**来自 `disposables` 的 `reverse()`，与树的顺序无关（第 3 节）。

**为什么它有用：** 一个插件卸载不干净时，`fiber.getEffects()` 能直接告诉你「还剩 outer 这棵子树，它下面挂 inner-a/inner-b」。这是框架里唯一可读的资源归属视图。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/fiber.ts:472` | `meta` 的创建（label + 空 children） |
| `vendor/cordis/src/fiber.ts:476-482` | `collect` 里把子节点塞进 children |
| `vendor/cordis/src/fiber.ts:542` | `defineProperty(wrapper, symbols.effect, meta)` |
| `vendor/cordis/src/fiber.ts:596-598` | `getEffects()` 的读取 |

## 试一试

1. 把 `return [a, b]` 改成 `return () => {}`：children 变成 0（普通函数没有元数据）。
2. 用生成器写法 `function* () { yield ctx.effect(...) }`，观察同样形成子节点。
3. 在 `ctx.provide(...)` 的 disposer 上打印 `symbols.effect`，看框架自己打的 label（`ctx.provide("name")`）。
