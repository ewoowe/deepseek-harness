# 24 · symbols.decorator：装饰器把注入信息挂在哪里

## 学什么

- `@Inject(name)` 用在**类**上：把名字写进类的静态 `inject`，并打上 `symbols.checkProto`。
- 用在**方法**上：信息记在方法函数的 `symbols.decorator` 上，并注册一个初始化器。
- 初始化器把「等依赖就绪再调用这个方法」推进 `symbols.initHooks`（25 课）。
- 类装饰器只影响加载排期；方法装饰器会让方法**自动执行一次**。

## 运行

```sh
node --import tsx/esm cordis-learning/24-decorator/index.ts
```

## 你会看到

```
──── 1. 类装饰器的产物 ────
  静态 inject 的键          : ["vault"]
  带 checkProto 标记        : true
  原型链上是否还有 inject   : null

──── 2. 方法装饰器的产物 ────
  方法上的 symbols.decorator: {"inject":{}}
  键名                      : inject

──── 3. 依赖就绪后自动执行 ────
  装饰器方法执行，读到 vault-ok
  Consumer fiber 状态       : 2
```

## 关键点

**装饰器只有两个落点：**

```ts
if (decorator.kind === 'class') {
  if (!Object.hasOwn(value, 'inject')) {
    defineProperty(value, 'inject', Object.create(Object.getPrototypeOf(value).inject ?? null))
    defineProperty(value.inject, symbols.checkProto, true)
  }
  value.inject[name] = config
} else if (decorator.kind === 'method') {
  const inject = (value[symbols.decorator] ??= {}).inject ??= Object.create(null)
  inject[name] = config
  decorator.addInitializer(function () {
    const property = this[symbols.tracker]?.property
    ;(this[symbols.initHooks] ??= []).push(() => {
      (this.ctx as Context).inject(inject, (ctx) => {
        return value.call(property ? withProps(this, { [property]: ctx }) : this)
      })
    })
  })
}
```

- 类：`inject[name] = undefined`（无配置），`checkProto` 让子类能继承（26 课）。
- 方法：`symbols.decorator` 只是**记录**，真正的排期在初始化器里；
- `property` 是 tracker 的 `property`（服务类实例才有），用于把注入的 ctx 换回 `this.ctx`。

**「自动执行」是激活期的一次调用：** hook 里 `ctx.inject(deps, cb)` 派生子 fiber，依赖满足时 cb 执行。它不是「每次调用方法都注入」——重复调用要自己再 `ctx.inject`。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/registry.ts:38-44` | 类分支：创建/复用静态 inject 并打标 |
| `vendor/cordis/src/registry.ts:45-55` | 方法分支：记录 metadata + 排队 hook |
| `vendor/cordis/src/fiber.ts:281-284` | fiber 消费 hooks 的位置 |

## 试一试

1. 把方法上的 `@Inject('vault')` 去掉，观察方法不再自动执行（类上的仍会排期）。
2. 在 `boot()` 里再 `ctx.inject(['vault'], …)` 一次，确认它是「按需派生」而不是缓存的注入。
3. 给 `boot()` 改成 async 并 `return` 一个 Promise，观察 fiber 是否等待（它等的是子 fiber，不是方法体）。
