# 28 · 可调用服务

## 学什么

- 服务对象本身可以**是函数**：`ctx.tally(5)` 和 `ctx.tally.add(2)` 在同一个对象上共存。
- 触发条件只有一条：类原型上有 `[Service.invoke]` 方法（`symbols.invoke`）。
- 类型侧需要**类 + 接口合并**：类给方法，接口给调用签名。
- invoke 体里的 `this` 是 traceable proxy：`this.ctx` 是**调用方**上下文，`this[symbols.caller]` 是**定义方**。
- 没有 `[Service.invoke]` 的服务就是普通对象，调用会抛 `TypeError`。

## 运行

```sh
node --import tsx/esm cordis-learning/28-callable-service/index.ts
```

## 你会看到

```
──── 1. 服务的两种身份 ────
提供者 fiber：2 active（已激活）
typeof ctx.tally：function
ctx.tally.name：tally
ctx.tally instanceof Tally：true

──── 2. 调用与属性 ────
ctx.tally(5)     → 5
ctx.tally.add(2) → 7
ctx.tally(1)     → 8

──── 3. this 指向谁 ────
最近一次 invoke 来自：consumer

──── 4. 对照组 ────
typeof ctx.clock：object
ctx.clock.now() 可用：true
调用 ctx.clock() 抛出：TypeError

──── 5. 卸载提供者 ────
提供者 fiber：4 disposed（已释放）
ctx.get('tally')：undefined

  · invoke 符号：Symbol(cordis.invoke)
```

两处值得盯着看：

1. 计数从 5 → 7 → 8，中间一次走 `[Service.invoke]`、一次走 `add` —— **函数身份和对象身份共享同一份状态**。
2. 第 3 节显示 `consumer` 而不是 `(root)`：那次调用发生在消费者插件里，`this.ctx` 指的就是**调用方**上下文。

## 关键点

**构造期发生了什么。** `super(ctx, 'tally')` 时，基类检测到原型上有 `[Service.invoke]`：

```ts
if (self[symbols.invoke]) {
  self = createCallable(name, joinPrototype(Object.getPrototypeOf(this), Function.prototype), tracker)
}
```

`createCallable` 造出一个函数对象，`joinPrototype` 把它的原型链接成「`Tally.prototype` 的副本 → `Function.prototype`」，构造函数最后 `return self`。所以 `new Tally(...)` 拿到的不是实例，而是这个函数。

**调用链。** `ctx.tally(5)` 触发函数对象的 `apply` 陷阱 → `applyTraceable`：

```ts
if (!value[symbols.invoke]) return Reflect.apply(value, thisArg, args)
return value[symbols.invoke].apply(proxy, args)
```

`this` 传的是 proxy 而不是原始对象，因此：

- `this.ctx` → 被 `tracker.property` 换成**调用方**的上下文；
- `this[symbols.caller]` → **定义方**上下文（`ctx.logger` 用它决定 logger 名字）。

**为什么 `instanceof` 仍然成立。** 原型链上是 `Tally.prototype` 的副本，普通 `instanceof` 会失败；`Service` 自定义了 `Symbol.hasInstance`，沿 `constructor` 链判断，所以 `ctx.tally instanceof Tally` 为 `true`。

**类型上必须接口合并。**

```ts
interface Tally {
  (step?: number): number
}

class Tally extends Service { /* … */ }
```

只写类，`ctx.tally(5)` 会直接报 `TS2349: This expression is not callable`。仓库里 `Http` 用的是同一手法：

```ts
export interface Http {
  (url: string | URL, config?: Http.RequestConfig): Promise<Response>
  get: Http.Request1
  // …
}
```

**ctx 属性名是全程序唯一的。** 所有示例共用同一份 `Context` 声明，07 已经占了 `ctx.counter`；本课因此改用 `ctx.tally`，否则两个不同的 `Counter` 类型会撞成 `TS2717`。

## 什么时候值得做成可调用服务

| 场景 | 例子 |
|---|---|
| 调用只是**语法糖**，真正的入口是方法 | `ctx.http(url)` 等价 `ctx.http.request('GET', url)` |
| 调用是**主要用法**，属性只是配套 | `ctx.logger('name')` 造 logger，`ctx.logger.info()` 直接用 |

普通服务（只有方法）更简单，别为了好看引入函数身份——它会让 `typeof`、`instanceof`、调试输出都多一层解释成本。

## 试一试

1. 删掉 `[Service.invoke]` 方法，重跑：`typeof ctx.tally` 变成 `object`，`ctx.tally(5)` 直接 `TypeError`。
2. 在 invoke 里加一行 `console.log((this as any)[symbols.caller]?.fiber?.name)`，再对比 `this.ctx.fiber?.name`：前者永远是定义方 `(root)`，后者随调用方变化。
3. 把 `interface Tally` 注释掉，看 `tsc --noEmit -p cordis-learning/tsconfig.json` 报出的 `TS2349`。
