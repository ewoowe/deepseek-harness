# 16 · symbols.extend：派生服务实例

## 学什么

- `svc[Service.extend](props)` 派生新实例：普通服务用 `Object.create(this)`，可调用服务用 `createCallable`。
- 派生**不新增 fiber、不重新注册**，只是「同一个类、另一份自有状态」。
- 可调用服务的派生物仍然是函数，且复用同一个 tracker。
- 派生对象改字段不影响原服务。

## 运行

```sh
node --import tsx/esm cordis-learning/16-extend/index.ts
```

## 你会看到

```
──── 1. 普通服务派生 ────
  derived !== 原实例            : true
  派生物的原型是调用者代理      : true
  derived.hello()               : derived
  derived.extra                 : 42
  原实例未受影响                : plain / extra=undefined

──── 2. 可调用服务派生 ────
  typeof 派生物                 : function
  仍然可调用                    : 5
  再调一次                      : 10
  tracker 是同一个对象          : true
  原服务状态未受影响            : 0

──── 3. 用派生做「定制副本」 ────
  起始值 10 的副本调用          : 11
  原服务仍是                    : 0
```

## 关键点

**两条分支：**

```ts
protected [symbols.extend](props?: any) {
  let self: any
  if (this[Service.invoke]) {
    self = createCallable(this.name, this, this[symbols.tracker])
  } else {
    self = Object.create(this)
  }
  return Object.assign(self, props)
}
```

| | 普通服务 | 可调用服务 |
|---|---|---|
| 派生物 | `Object.create(this)` | `createCallable(name, this, tracker)` |
| 原型 | **调用它的那个代理**（`extend` 里的 `this`） | 原可调用对象 |
| 可调用 | 否 | 是（`[symbols.invoke]` 沿原型链找到） |
| tracker | 沿原型链共享同一份 | 显式传入同一份 |

**「派生物的原型是调用者代理」** 这点容易忽略：`Object.create(this)` 里的 `this` 是本次调用的 thisArg，也就是你读出来的那个 traceable proxy，所以派生物依然能享受 `ctx` 绑定。用 `svc[symbols.original]` 拿 raw 再调 `extend`，原型就会变成原始对象——这正是「同一段代码两种行为」的来源。

**用途：** 给某个消费者定制一份带不同默认值的服务（`Http.extend({ config })` 就是这招）；注意它不改变 `ctx.svc`，只影响你手里的副本。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/service.ts:68-76` | 两条分支与 `Object.assign` |
| `vendor/cordis/src/utils.ts:236-243` | `createCallable` 造出的函数如何读 `self['ctx']` |
| `vendor/cordis/src/service.ts:71` | 可调用派生传入的 `this[symbols.tracker]` |

## 试一试

1. 去掉 `hello` 覆盖，只传 `{ extra: 42 }`：`derived.hello()` 仍然返回 `'plain'`（沿原型链找到）。
2. 用 `plain[symbols.original][Service.extend]` 再派生一次，比较 `Object.getPrototypeOf` 的差别。
3. 给可调用派生传 `{ value: 100 }`，确认第一次调用就从 101 开始。
