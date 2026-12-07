# 08 · 嵌套插件与父子 fiber

## 学什么

- 插件里可以再 `ctx.plugin(...)`，形成一棵 **fiber 树**。
- 子上下文**继承**父上下文的服务视图：父提供的服务，子能直接看到。
- 父 fiber 卸载时，**整棵子树级联卸载**（包括各自的 effect）。
- 反过来不成立：单独卸载子 fiber，父插件继续存活。

## 运行

```sh
node --import tsx/esm cordis-learning/08-nested-plugins/index.ts
```

## 你会看到

```
──── 1. 三层都起来了 ────
  parent     uid=1  2 active（已激活）
  child      uid=3  2 active（已激活）
  grandchild uid=4  2 active（已激活）
  三个 uid 各不相同 → 三层是三个独立 fiber，不是同一个。

──── 2. 单独卸载 child ────
  parent     2 active（已激活）  ← 不受影响
  child      4 disposed（已释放）
  grandchild 4 disposed（已释放）  ← 跟着 child 一起走
```

（uid 2 是父插件里 `c.plugin(Counter)` 那个提供服务的 fiber。）

## 关键点

**「上下文继承」是全部机制。** 没有额外的父子管理 API：`c.plugin(...)` 创建的 fiber
只是把 `c` 作为父上下文，于是服务解析沿原型链往上走。所以子插件能看到 `counter`，
不需要 import、不需要传参。

**卸载方向是单向的。** 子依赖父，所以「先释放依赖者，再释放被依赖者」总是安全的。
这也是为什么要把 `board` 之类的服务放在树的上层。

**子插件的依赖不属于父插件的 `inject`。** 父插件不因为子插件需要 `counter` 就被门禁 ——
这正是 06 里 `ctx.inject` 的语义。反过来说，**诊断工具必须遍历整棵 fiber 树**才能看到
完整的依赖，只看 `entry.fiber` 会漏。

## 试一试

在 `child` 里把 `inject: ['counter']` 删掉，改成 `childCtx.get('counter')`：会得到
`undefined`。

因为父插件那行 `c.plugin(Counter)` 创建的 fiber 还停在 `loading`，服务尚未可用 ——
**「服务已经在树上」和「服务已经可用」是两件事**。这也正是 `inject` 存在的意义：
它让子 fiber 等到对方真正就绪，而不是让作者去猜时序。
