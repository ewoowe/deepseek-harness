# 06 · 依赖变化时会发生什么（硬依赖 vs 运行时注入）

这是整套教程里**最容易误解**的一节，也是 dsh 代码里写法分歧最多的地方。

## 学什么

两种声明依赖的方式，语义完全不同：

| 写法 | 缺少服务时 | 服务变化时 |
|---|---|---|
| `inject: ['store']` | 整个插件不加载（`pending`） | 整个 fiber 重载，`apply` 再跑一次 |
| `ctx.inject(['store'], cb)` | 父插件照常加载，只多一个等待的子 fiber | 只重建子 fiber，父插件不动 |

`ctx.inject(deps, cb)` 其实等价于 `ctx.plugin({ inject: deps, apply: cb })` —— 它创建的是
一个**子 fiber**，有自己的 uid。

## 判断标准只有一句话

> 缺少这个服务时，插件还应该存在吗？

- **不应该** → 写 `inject`。例如「数据库客户端」没有数据库就没有意义。
- **应该** → 写 `ctx.inject`。例如「有搜索服务时顺便注册搜索命令」。

## 运行

```sh
node --import tsx/esm cordis-learning/06-inject-reactivity/index.ts
```

## 你会看到

```
──── 1. 还没有 store 时 ────
  hard：0 pending（等待依赖）
  soft 父：2 active（已激活）
  soft 子：0 pending（等待依赖）
  父 fiber uid=2，子 fiber uid=3（不是同一个）

──── 3. 替换 store ────
  [hard] apply 第 2 次
  [soft] 子 fiber 第 2 次激活，读到 第二代 store
  soft 父：2 active（已激活）（自始至终没有重建）
```

**「替换服务」在 Cordis 里就是「撤销旧实现 + 提供新实现」**（同一作用域不允许同名双提供）。
硬依赖随后整棵重载，软依赖只换了子 fiber。

```
──── 4. 撤销 store ────
  hard：0 pending（等待依赖）
  soft 父：2 active（已激活）
  soft 子：0 pending（等待依赖）
```

## 关键点

**硬依赖的重载是设计意图，不是副作用。** 服务换了实现，依赖它的插件就应该用新实现
重新初始化一次，否则会拿着过期状态继续跑。

**不要用 `ctx.get()` 绕过依赖声明。** 在 `apply` 里 `ctx.get('store')` 拿到 `undefined`
然后自己写 `if (!store) return`，等于把 Cordis 的依赖管理退化成了手工判空 —— 服务后来
出现时也不会重试。

**嵌套 fiber 的依赖也算这个插件的依赖。** dsh 的 `plugin-graph` 插件就是因为只读了
`entry.fiber.inject`、漏掉子 fiber，才漏报了 45 条依赖边。

## 试一试

把 `hard` 的 `inject: ['store']` 删掉，改成在 `apply` 里用 `c.get('store')`，观察
「提供 store 之后 hard 再也不会被唤醒」—— 这就是绕过依赖声明的代价。
