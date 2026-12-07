# 31 · symbols.caller：代理上的「定义方」context

## 学什么

- traceable proxy 把上下文分开放：`symbols.caller` 是定义方，`tracker.property`（服务是 `ctx`）是使用方。
- 没有影子时两者相等；进入服务内部后 `this[symbols.caller]` 仍是定义方，`this.ctx` 是它的影子副本。
- 两者都只读：`Reflect.set(svc, symbols.caller, x)` 返回 `false`。
- 框架靠它取「谁定义的」：`ctx.logger()` 用 `caller.fiber` 决定 logger 名字。

## 运行

```sh
node --import tsx/esm cordis-learning/31-caller/index.ts
```

## 你会看到

```
──── 1. 定义方 vs 使用方 ────
  root 里调用      : caller=root  this.ctx=root  same=false
  无影子的情况(logger 代理): caller === ctx ? true
  consumer 里调用  : caller=consumer  this.ctx=consumer  same=false

──── 2. 写入被拒绝 ────
  Reflect.set(svc, symbols.caller, 1) : false
  Reflect.set(svc, 'ctx', ctx)        : false
  读 symbols.caller 仍是对象          : object

──── 3. 框架里的 caller（logger 取名字） ────
  root 上 ctx.logger().name          : root
  my-plugin 里 ctx.logger().name     : my-plugin
```

## 关键点

**`same=false` 但名字相同**，因为这些方法是在**影子**里跑的：

- `symbols.caller` = 「写这次调用的地方」的 ctx（root / consumer）；
- `this.ctx` = 该 ctx 的影子副本（`useSite.extend({ [symbols.shadow]: … })`）。

对象不同、fiber 名相同。对比第一行下面的 logger 代理：`noShadow` 服务不建影子，所以 `caller === ctx` 为 `true`。

**为什么拆成两个：** 定义方决定「解析到哪个实现」（`locate(defSite, prop)`），使用方决定「intercept / effect 挂谁身上」。30 课的 getter 例子是拆分最明显的地方（`defSite=probe-plugin`、`useSite=root`）。

**只读是刻意的：**

```ts
if (prop === symbols.caller) return defSite
...
set: (target, prop, value, receiver) => {
  if (prop === symbols.caller) return false
```

它描述的是调用栈事实，不是可写状态；写它没有任何合理语义，所以直接拒绝。

**框架用法：** `LoggerService[symbols.invoke]` 取 `caller` 的 fiber 来决定 logger 名字与 `WeakRef`：

```ts
const caller = (this as any)[symbols.caller] as Context | undefined
const fiber = (caller ?? this.ctx).fiber
```

第 3 节把这个效果直接打出来了：root 上读叫 `root`，插件里读叫 `my-plugin`。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/utils.ts:179` | `prop === symbols.caller` 分支返回 `defSite` |
| `vendor/cordis/src/utils.ts:209` | set 陷阱对 `caller` 返回 `false` |
| `vendor/cordis/src/logger.ts:244-246` | 框架里唯一用 `caller` 取 fiber 名的地方 |

## 试一试

1. 把 `Report` 改成 `noShadow: true`（覆盖 tracker），第 1 节会出现 `same=true`。
2. 在 `where()` 里打印 `Object.hasOwn(this.ctx, symbols.shadow)`，确认方法体内是影子。
3. 用 `(ctx.report as any)[symbols.caller] === ctx` 判断「定义方是否就是当前 ctx」——在 consumer 里为 `false`。
