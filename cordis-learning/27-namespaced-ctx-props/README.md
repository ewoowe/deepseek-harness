# 27 · 带命名空间的 ctx 属性，以及 receiver 的传递

## 为什么单独讲一节

`ctx` 上的属性通常是**裸名字**：`ctx.on`、`ctx.emit`、`ctx.plugin`。但 Cordis 允许注册
**名字里带点号**的属性，也就是「命名空间」属性 —— `ctx['catalog.summary']`。

这一层不常用，却是理解 `symbols.receiver` 的唯一入口：它只在**点号访问**时才会被注入。
本示例把这条休眠的路径显式用起来，同时暴露一个必须避开的写法。

## 学什么

| 写法 | 效果 |
|---|---|
| `ctx.mixin('catalog', ['write'])` | 提升为裸名字 → `ctx.write` |
| `ctx.accessor('catalog.summary', { get })` | 注册命名空间属性 → `ctx['catalog.summary']` |
| `ctx.catalog.summary` | 属性存在时被**重定向**到同一个 accessor |

## 运行

```sh
node --import tsx/esm cordis-learning/27-namespaced-ctx-props/index.ts
```

## 你会看到

```
──── 1. 裸名字的 mixin 不会产生命名空间 ────
  typeof ctx.write         : function          ← 被提升了
  typeof ctx['catalog.summary'] : undefined   ← 还没有
  typeof ctx.catalog.write   : function      ← 代理上的原始方法
```

```
──── 2. 两种拼写都可用 ────
  ctx.catalog.write('a')      → 1
  ctx.write('b')            → 2
  ctx['catalog.summary']      → 2 行
  ctx.catalog.summary         → 2 行
```

```
──── 3. accessor 收到的 receiver 不同 ────
  ctx['catalog.trace'] → trace
  ctx.catalog.trace    → trace
  括号形式: undefined
  点号形式: 有值（可还原原实例：true）
```

```
──── 4. this.ctx 是否还是调用方 ────
  this.ctx === 消费插件上下文 : false
  this.ctx.fiber === 消费者 fiber : true
  身份不等但 fiber 相同 —— 归属看 fiber，不看对象身份。
  （转发的 accessor 拿到的 this 是一个只覆盖了 receiver 的包装对象，
    所以 === 为 false；监听器 / effect 记在哪个 fiber 上才是实质。）
```

## 四个关键点

**一、两种拼写汇到同一个 accessor。** 命名空间不是副本，`ctx['catalog.summary']` 与
`ctx.catalog.summary` 执行的是同一段 getter。代码里那句注释说得很直白：

```184:185:vendor/cordis/src/utils.ts
      // `ctx` rather than `useSite`, so that `ctx.foo.bar` and `ctx['foo.bar']` are
      // governed by the same def site
```

**二、`receiver` 是调用期数据，不是状态。** 点号形式下，框架用一个临时 `withProps`
代理把「调用方实际持有的对象」注入进去：

```187:187:vendor/cordis/src/utils.ts
        return Reflect.get(ctx, `${tracker.associate}.${prop}`, withProp(ctx, symbols.receiver, receiver))
```

它不会被写到 ctx 上（`symbols.receiver` 在全仓只出现 4 次，两处写、两处读），所以一次
访问结束后就没了。括号形式没有这层包装，拿到的就是 `undefined`。

**三、归属看 fiber，不看对象身份。** 通过命名空间调用服务方法时，`this.ctx` 不等于
消费者对象本身（它是一个只覆盖了 `receiver` 的包装），但 `this.ctx.fiber` 与消费者
**完全相同** —— 监听器和 effect 记在哪个 fiber 上，才是实质。

**四、有一个必须避开的写法。** 如果命名空间属性的实现回头读**同名成员**：

```ts
ctx.accessor('catalog.write', {
  get() { return this['catalog'].write },   // ← 读回自己
})
```

读 `this['catalog'].write` 时，traceable 代理发现 `props['catalog.write']` 存在，又重定向回
同一个 accessor —— 无限递归。`mixin` 的字典形式恰好会生成这种结构：

```ts
ctx.mixin('catalog', { write: 'catalog.write' })   // RangeError: Maximum call stack size exceeded
```

正确的做法是让实现读**不同名**的成员（示例里 `catalog.whoAmI` 读的是
`catalog.currentContext()`），或者干脆换一个前缀。

## 为什么仓库里没有这种用法

- `vendor` 与 `packages` 中没有任何带点号的 `accessor`；
- 既有的 `mixin` 调用都用数组形式：`ctx.mixin('timer', ['timeout', ...])`、
  `ctx.mixin('satori', ['bots'])`；
- 按自然方式命名（`服务名.成员名`）会踩上面那个递归。

所以 `symbols.receiver` 在实践中恒为 `undefined`。它是为「既要命名空间、又要两种拼写
一致」预留的扩展点，只是目前没有使用者。

## 试一试

把第 2 节 `catalog.summary` 的 getter 改成 `return this['catalog'].summary`，跑一下 —— 你会
得到与第 5 节相同的 `RangeError`，从而亲手确认那条约束。
