# 15 · symbols.check：服务的可用性谓词

## 学什么

- `ctx.provide(name, value, check)` 的第三个参数是可用性谓词。
- 谓词为 `false` 时，依赖该服务的插件停在 **pending**，不是报错。
- 条件变化后要显式 `ctx.reflect.notify([name])` 才会重新判定。
- 撤销 provide 的 disposer 会让消费者退回 pending。

## 运行

```sh
node --import tsx/esm cordis-learning/15-check/index.ts
```

## 你会看到

```
──── 1. 谓词为 false 时不唤醒消费者 ────
  ready=false 时 consumer：0 pending（等待依赖）

──── 2. 条件就绪 + notify ────
  消费者激活，读到 gate.state = closed
  notify 之后 consumer  ：2 active（已激活）

──── 3. 撤销 provide ────
  撤销之后 consumer     ：0 pending（等待依赖）
```

## 关键点

**类型上的小坑：** `ctx.provide` 只声明了两个参数，第三个谓词在 `ctx.reflect.provide` 上才有类型；示例里写 `(ctx as any).provide(...)` 是为了避开这一点（运行时是同一个实现）。

**注册时把谓词交给 reflect：**

```ts
self.ctx.reflect.provide(name, self, this[symbols.check])
```

`provide` 把它存进 `Impl.check`，之后每次判定都调用：

```ts
if (impl.check && !impl.check.call(getTraceable(this.ctx, impl.value))) {
  return delete this._store[name]
}
```

注意 `check` 的 `this` 是**服务代理**，所以谓词里可以直接读服务状态。

**pending 与 failed 的区别：**

| 状态 | 含义 |
|---|---|
| `0 pending` | 依赖尚未就绪（服务不存在 / check 为 false） |
| `3 failed` | 已经尝试加载但抛错 |

check 提供的是「暂时不可用」这种**合法中间态**，适合等网络、磁盘、登录态。

**notify 的必要性：** 框架不会轮询谓词。条件变了要自己通知：

```ts
ctx.reflect.notify(['gate'])
```

`notify` 的第二个参数是隔离域过滤器（`ctx[symbols.isolate][name] === this.ctx[symbols.isolate][name]`），这也是 23 课的主题。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/service.ts:60` | 服务注册时把 `[Service.check]` 传给 reflect |
| `vendor/cordis/src/fiber.ts:625-636` | `_checkImpl`：谓词被调用、false 时移除绑定 |
| `vendor/cordis/src/reflect.ts:341-342` | 已激活时注册完立刻 `notify` |

## 试一试

1. 把谓词改成读服务自身状态（`function (this: any) { return this.state === 'open' }`），再用 `ctx.reflect.set('gate', { state: 'open' })` 改状态。
2. 删掉 `notify` 那一行：消费者会一直 pending（框架不轮询）。
3. 把 `inject: ['gate']` 改成 `inject: { gate: null }`，观察行为一致。
