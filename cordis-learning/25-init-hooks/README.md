# 25 · symbols.initHooks：延迟初始化队列

## 学什么

- 方法装饰器会在实例构造完成后，把「等依赖再执行」的闭包推进 `instance[symbols.initHooks]`。
- fiber 在 `new` 之后、`init` 之前同步遍历这个数组并调用每个 hook。
- 每个 hook 通过 `ctx.inject(deps, cb)` 派生子 fiber，方法真正执行发生在依赖就绪之后。
- 顺序固定：构造 → hooks → init → 激活。

## 运行

```sh
node --import tsx/esm cordis-learning/25-init-hooks/index.ts
```

## 你会看到

```
──── 1. hooks 的排队与消费 ────
  构造完成后 hooks 数量     : 2（两个装饰方法各一个）
  hook 是函数吗             : true
  执行顺序                  : constructor → first → second

──── 2. 依赖缺失时只停住子 fiber ────
  没有 depot 依赖时父 fiber : 2（构造成功，装饰方法未跑）
  first 是否被执行          : false
```

## 关键点

**消费点只有一处：**

```ts
const instance = new runtime.callback(this.ctx, config)
for (const hook of instance?.[symbols.initHooks] ?? []) {
  hook()
}
return instance?.[symbols.init]?.()
```

注意三点：

1. 只有**类式插件**有实例，函数式插件没有 `initHooks` 也没有 `init`；
2. hooks 是**同步**遍历的，hook 本身要快（它只是排队，重活交给子 fiber）；
3. hooks 数组不会被清空，激活后仍可读。

**排队发生在初始化器里**（24 课的代码）：`decorator.addInitializer(...)` 在实例构造末尾执行，所以 hooks 一定在 `new` 返回前就绪。

**子 fiber 的意义：** `ctx.inject(deps, cb)` 等价于 `ctx.plugin({ inject: deps, apply: cb })`。多个装饰方法互不阻塞：某个依赖缺失只让它自己的子 fiber 停在 pending。

| 缺什么 | 谁 pending |
|---|---|
| 类上 `@Inject` 的服务 | 整个消费者 fiber（加载排期） |
| 方法上 `@Inject` 的服务 | 该方法的子 fiber（父 fiber 仍 active） |

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/registry.ts:48-55` | hook 的入队内容 |
| `vendor/cordis/src/fiber.ts:280-284` | `new` → hooks → init |
| `vendor/cordis/src/registry.ts:300-302` | `ctx.inject` = 派生子 fiber |

## 试一试

1. 给 `Consumer` 再加一个 `@Inject('missing-service')` 方法，观察只有它的子 fiber pending。
2. 把 hook 改造成会抛错的函数，观察激活过程是否被中断（hooks 同步抛错会向上冒泡）。
3. 打印 `instance[symbols.initHooks][0].toString().slice(0, 60)`，看清它只是薄薄一层排队闭包。
